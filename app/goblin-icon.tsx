import Image from "next/image";
import type { PilotProduct } from "@/lib/pilot-config";
import styles from "./goblin-icon.module.css";

/** A product's drawing beside its name. The name carries the meaning, so the picture is decorative. */
export function GoblinIcon({ product }: { product: PilotProduct }) {
  return <Image className={styles.icon} src={`/goblins/${product}.svg`} alt="" width={56} height={56} unoptimized />;
}
