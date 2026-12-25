"use client";

import { useActionState, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { pilotProducts, type PilotProduct } from "@/lib/pilot-config";
import { offers, withDeviceZone, type TimeZoneGroup } from "@/lib/time-zones";
import { issue, redeem, revoke, type Result } from "./actions";

const initial: Result = { message: "" };

// Only the browser knows the device's zone. Read this way, the server's page and
// the browser's first pass both say "none", so they match; then the browser fills it in.
const neverChanges = () => () => {};
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "";
const noZone = () => "";

export function RedeemForm({ product, zones }: { product: PilotProduct; zones: TimeZoneGroup[] }) {
  const [state, action, pending] = useActionState(redeem, initial);
  const device = useSyncExternalStore(neverChanges, deviceZone, noZone);
  const [chosen, setChosen] = useState<string>();
  const offered = withDeviceZone(zones, device);
  // Start on the device's zone; once the person picks, their pick stays, also after a refused code.
  const timeZone = chosen ?? (offers(offered, device) ? device : "");
  // React empties a form after each attempt, and does not put back a dropdown whose
  // value it was given (react-dom 19.3). Put the choice back before the page is drawn.
  const select = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    if (select.current && select.current.value !== timeZone) select.current.value = timeZone;
  });
  return (
    <form action={action}>
        <input type="hidden" name="product" value={product} />
      <label>Invite code<input name="code" required maxLength={43} autoComplete="off" autoCapitalize="none" spellCheck={false} /></label>
      <label>Time zone
        <select ref={select} name="timeZone" required value={timeZone} onChange={(event) => setChosen(event.target.value)}>
          <option value="">Choose your time zone</option>
          {offered.map((group) => (
            <optgroup key={group.region} label={group.region}>
              {group.zones.map((zone) => <option key={zone.value} value={zone.value}>{zone.label}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <button className="button" disabled={pending}>Redeem</button>
      <p role="status">{state.message}</p>
    </form>
  );
}

export function OperatorForms({ product }: { product: PilotProduct }) {
  const [issued, issueAction, issuing] = useActionState(issue, initial);
  const [revoked, revokeAction, revoking] = useActionState(revoke, initial);
  return (
    <div>
      <p>These forms are for {pilotProducts[product].name} only.</p>
      <form action={issueAction}>
        <input type="hidden" name="product" value={product} />
        <label>Tester’s verified email<input name="email" type="email" required maxLength={320} /></label>
        <button className="button" disabled={issuing}>Issue invite</button>
        <p role="status">{issued.message}</p>
        {issued.invite && <dl>
          <dt>Invite code</dt><dd><code>{issued.invite.code}</code></dd>
          <dt>Invite ID</dt><dd><code>{issued.invite.id}</code></dd>
        </dl>}
      </form>
      <form action={revokeAction}>
        <input type="hidden" name="product" value={product} />
        <label>Invite ID<input name="id" required maxLength={36} /></label>
        <button className="button" disabled={revoking}>Revoke invite and access</button>
        <p role="status">{revoked.message}</p>
      </form>
    </div>
  );
}
