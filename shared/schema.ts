// No database — pure API proxy dashboard. Just TypeScript types.

export interface Lead {
  record_id: string;
  name: string;
  email: string;
  phone: string;
  instagram: string;
  what_they_sell: string;
  demand_collected: string;
  est_monthly_spend: number | null;
  est_monthly_spend_currency: string;
  lead_source: string;
  lead_stage: string;
  lead_score: number | null;
  platforms: string;
  outreach_state: string;
  how_they_like_to_buy_v2: string;
  whatsapp_last_inbound_message: string;
  whatsapp_last_inbound_date: string;
  generic_notes: string;
}

export interface Channel {
  name: string;
  channel_url: string;
  members: ChannelMember[];
  last_message: string;
  last_message_at: string;
  dashboard_link: string;
  recent_messages: Message[];
}

export interface ChannelMember {
  user_id: string;
  nickname: string;
}

export interface Message {
  message_id: string;
  message: string;
  user_id: string;
  created_at: string;
}
