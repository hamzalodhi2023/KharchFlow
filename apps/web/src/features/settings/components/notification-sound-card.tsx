import { BellRing } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { SwitchField } from '@/components/ui/switch'
import {
  playNotificationSound,
  primeNotificationSound,
  setNotificationSoundEnabled,
  useNotificationSoundEnabled,
} from '@/features/notifications/sound'

export function NotificationSoundCard() {
  const enabled = useNotificationSoundEnabled()

  return (
    <Card>
      <CardHeader
        title="Notifications"
        description="Alerts for refreshes, sync results and other account activity."
        action={<BellRing className="size-4 text-ink-subtle" aria-hidden="true" />}
      />
      <CardContent className="space-y-3">
        <SwitchField
          id="notification-sound-enabled"
          checked={enabled}
          onCheckedChange={(value) => {
            setNotificationSoundEnabled(value)
            // Toggling is a gesture, so it is the right moment to unlock audio.
            if (value) {
              primeNotificationSound()
              playNotificationSound()
            }
          }}
          label="Play a sound for new notifications"
          description="A short chime plays once when a new notification arrives — never for ones you have already seen."
          note="If your browser blocks sound until you interact with the page, the first click or tap enables it. This setting is saved on this device."
        />
      </CardContent>
    </Card>
  )
}
