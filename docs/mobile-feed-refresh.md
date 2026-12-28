# Mobile feed refresh and notification delivery

## Feed refresh contract

- The authenticated feed endpoint is `GET /api/jobs`.
- Normal requests may use the shared 15-minute `JOBS_CACHE_KV` cache.
- A user-initiated refresh and a scheduled native background refresh use `GET /api/jobs?refresh=1` to bypass stale cache entries. The backend retains a 60-second anti-stampede window for forced refreshes.
- Android WorkManager schedules periodic refresh with a 15-minute minimum interval, subject to OS battery and network scheduling.
- iOS BackgroundTasks requests refresh no earlier than 15 minutes; iOS decides when the task actually runs.

## Sources

The worker normalizes remote listings from Remote OK, Jobicy, We Work Remotely, Remotive, Arbeitnow, Working Nomads, Himalayas, and NoDesk. Each response includes per-source availability and listing counts so clients can show partial source outages rather than treating one failed board as a total outage.

## Notification delivery boundary

Android and iOS currently create local notifications after a successful foreground or permitted background feed refresh. This is not a server-initiated push service. True push while the app is not running requires registered device tokens and configured Firebase Cloud Messaging / Apple Push Notification service credentials and server-side token delivery. OS background scheduling is best-effort and cannot guarantee exact 15-minute delivery.
