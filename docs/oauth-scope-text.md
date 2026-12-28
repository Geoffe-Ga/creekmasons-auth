# What people read when they approve a goblin

Clerk's consent screen lists each permission by its **Description**. With no description it shows the bare key, such as `nutrition:read`. Claude connects to all nine goblins as one client, so the screen's title says "Claude" and these lines are the only place that names the goblin.

Descriptions can only be typed in the Clerk Dashboard, by the owner. Choose **Production** first, then **Developer → OAuth applications → Scopes**. On each row open **Actions → Edit**, paste the line below into **Description**, and save. Leave the name and the key alone: Clerk and the goblins match on the key.

### `nutrition:read`

```text
See your saved foods, food log and daily totals in Macro Goblin.
```

### `nutrition:write`

```text
Add foods and log, correct or delete entries in Macro Goblin.
```

### `workouts:read`

```text
See your active workout and training history in Iron Goblin.
```

### `workouts:write`

```text
Record sets and update your training records in Iron Goblin.
```

### `freedom:read`

```text
See everything in your Freedom Goblin journal: disturbances, reflections, patterns, qualities and attachment details.
```

### `freedom:write`

```text
Add, edit and permanently delete entries in your Freedom Goblin journal, including all of it at once.
```

### `gumption:read`

```text
See your practice prompts, attempts, ratings, reminders and preferences in Gumption Goblin.
```

### `gumption:write`

```text
Draw prompts, record attempts, change your reminders and preferences, and permanently delete records in Gumption Goblin, including all of them at once.
```

### `habit:read`

```text
See your habits, what's due today, your check-offs, reviews and reminders in Habit Goblin.
```

### `habit:write`

```text
Create and change habits, record or delete events, and manage reviews and reminders in Habit Goblin.
```

### `mood:read`

```text
See your check-ins, emotion words, summaries and reminder schedules in Mood Goblin.
```

### `mood:write`

```text
Add and edit check-ins, emotion words and reminder schedules in Mood Goblin, and permanently delete check-ins and reminders.
```

### `shoppin:read`

```text
See your wishlist in Shoppin' Goblin.
```

### `shoppin:write`

```text
Add, edit, archive and permanently delete wishlist items in Shoppin' Goblin. It can't buy anything.
```

### `wavelength:read`

```text
Browse the shared Wavelength catalog in Wavelength Goblin. The catalog holds no personal data.
```

### `drain:read`

```text
See the repos on your App Goblin board, their issue counts and the questions waiting on you.
```

### `drain:write`

```text
Send issue counts and waiting questions to App Goblin, for the repos you added to your board and no others.
```

### `drain:repos`

```text
Add and remove the repos on your App Goblin board.
```

Only the dashboard page ever asks for this last one.

## Pictures

Each client document names its goblin's picture (`logo_uri`, from `public/goblins/`), and Clerk copies the picture when it reads the document. After a change, open the client in **OAuth applications** and choose **Refresh metadata**. Claude's own client carries Claude's picture and is not ours to change.
