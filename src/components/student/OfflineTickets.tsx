import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors, fonts, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';
import { listOfflineTickets, type OfflineTicket } from '@/lib/offline-tickets';

/** Tickets saved on this device, for when the server cannot be reached. */
export function OfflineTickets() {
  const [tickets, setTickets] = useState<OfflineTicket[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listOfflineTickets().then((items) => {
      if (active) setTickets(items);
    });
    return () => {
      active = false;
    };
  }, []);

  if (tickets.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Tickets saved on this device</Text>
      {tickets.map((ticket) => {
        const open = openId === ticket.registrationId;
        return (
          <Card key={ticket.registrationId} style={styles.card}>
            <Text style={styles.title}>{ticket.title}</Text>
            <Text style={styles.sub}>
              {formatDateTime(ticket.startAt)}
              {ticket.venue ? ` · ${ticket.venue}` : ''}
            </Text>
            {open ? (
              <View style={styles.qr}>
                <QRCode
                  value={ticket.qrPayload}
                  size={190}
                  color={colors.brandInk}
                  backgroundColor="#FFFFFF"
                />
              </View>
            ) : null}
            <Button
              label={open ? 'Hide QR' : 'Show ticket QR'}
              icon="qr-code-outline"
              variant={open ? 'secondary' : 'primary'}
              onPress={() => setOpenId(open ? null : ticket.registrationId)}
            />
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: spacing.md },
  heading: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  card: { gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  sub: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink3 },
  qr: { alignSelf: 'center', padding: spacing.md, backgroundColor: '#FFFFFF' },
});
