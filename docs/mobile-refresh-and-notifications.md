# Mobile refresh and notifications

- Manual refreshes on Android and iOS call `GET /api/jobs?refresh=1`.
- Returning to the foreground refreshes the feed when the last successful refresh is at least five minutes old.
- Android WorkManager and iOS BackgroundTasks request periodic refresh; operating systems control the actual execution time.
- The worker aggregates Remote OK, Jobicy, We Work Remotely, Remotive, Arbeitnow, Working Nomads, Himalayas, and NoDesk, and returns per-source status.
- Device notifications are currently generated locally after feed refresh. True remote push while an app is not running requires APNs/FCM device-token registration and server credentials; the current backend does not claim that capability.
