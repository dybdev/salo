export type TripStatus = 'collecting' | 'funded' | 'booked';
export type PaymentStatus = 'reported' | 'confirmed' | 'rejected';
export type Method = 'gcash' | 'maya' | 'cash' | 'bank' | 'other';
export type WalletProvider = Extract<Method, 'gcash' | 'maya'>;

export type TripSummary = {
  id: string;
  name: string;
  booking_id: string;
  booking_name: string;
  target_centavos: number;
  due_on: string;
  confirmed_centavos: number;
  remaining_centavos: number;
  status: TripStatus;
  viewer_role: 'organizer' | 'member';
  viewer_member_id: string;
  member_count: number;
  created_at: string;
};

export type Member = { id: string; display_name: string; role: 'organizer' | 'member'; claimed: boolean };
export type Share = {
  id: string; member_id: string; display_name: string; amount_centavos: number;
  confirmed_centavos: number; reported_centavos: number; remaining_centavos: number;
};
export type Payment = {
  id: string; share_id: string; amount_centavos: number; method: Method;
  status: PaymentStatus; created_at: string; resolved_at: string | null;
};
export type Wallet = {
  id: string; provider: WalletProvider; recipient_name: string; account_hint: string | null; qr_path: string | null;
};
export type Trip = TripSummary & { members: Member[]; shares: Share[]; payments: Payment[]; wallets: Wallet[] };
export type Invite = { token: string; expires_at: string; member_id: string; trip_id: string };
export type NewTrip = { name: string; booking: string; targetCentavos: number; dueOn: string; members: string[] };

export const methodLabels: Record<Method, string> = {
  gcash: 'GCash', maya: 'Maya', cash: 'Cash', bank: 'Bank transfer', other: 'Other',
};
