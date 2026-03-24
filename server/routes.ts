import type { Express } from "express";
import { createServer, type Server } from "http";
import { cache } from "./storage";
import type { Lead, Channel, Message } from "@shared/schema";

// API credentials — internal tool only
const ATTIO_API_KEY = "4b438538b254c31a4ed129e90ae231bc197250c01fad0d99a7cd3ba332bf912b";
const ATTIO_BASE = "https://api.attio.com/v2";
const SENDBIRD_APP_ID = "C95825E2-F797-434C-B723-18B6B6194CFA";
const SENDBIRD_TOKEN = "e1a895365a96ad7d77c8ab17c54df9bd7915dde8";
const SENDBIRD_BASE = `https://api-${SENDBIRD_APP_ID}.sendbird.com`;
const FREDDY_USER_ID = "freddy@joinfleek.com";

// Known lead sources to fetch (excludes blank and "Account Managed")
const LEAD_SOURCES = [
  "AI - Depop Scraper",
  "AI - Folk Backlog",
  "AI - Gov.UK Scraper",
  "AI - Physical Shop Scraper",
  "AI - Whatnot Scraper",
  "Inbound (Signup)",
  "Manual Outbound",
  "Outbound - AI",
];

function extractField(record: any, slug: string): string {
  const values = record?.values?.[slug];
  if (!values || !Array.isArray(values) || values.length === 0) return "";
  const v = values[0];

  // personal-name
  if (v.first_name !== undefined || v.last_name !== undefined || v.full_name !== undefined) {
    return v.full_name || `${v.first_name || ""} ${v.last_name || ""}`.trim();
  }
  // email-address
  if (v.email_address !== undefined) return v.email_address || "";
  // phone-number
  if (v.phone_number !== undefined) return v.phone_number || "";
  // currency
  if (v.currency_value !== undefined) return String(v.currency_value ?? "");
  // select/status
  if (v.option?.title !== undefined) return v.option.title;
  if (v.status?.title !== undefined) return v.status.title;
  // number
  if (typeof v.value === "number") return String(v.value);
  // text / date
  if (v.value !== undefined) return String(v.value ?? "");
  return "";
}

function extractCurrency(record: any, slug: string): { value: number | null; code: string } {
  const values = record?.values?.[slug];
  if (!values || !Array.isArray(values) || values.length === 0) return { value: null, code: "" };
  const v = values[0];
  return {
    value: v.currency_value != null ? Number(v.currency_value) : null,
    code: v.currency_code || "GBP",
  };
}

function recordToLead(record: any): Lead {
  const currency = extractCurrency(record, "est_monthly_spend");
  return {
    record_id: record.id?.record_id || "",
    name: extractField(record, "name"),
    email: extractField(record, "email_addresses"),
    phone: extractField(record, "phone_numbers"),
    instagram: extractField(record, "instagram"),
    what_they_sell: extractField(record, "what_they_sell"),
    demand_collected: extractField(record, "demand_collected"),
    est_monthly_spend: currency.value,
    est_monthly_spend_currency: currency.code,
    lead_source: extractField(record, "lead_source"),
    lead_stage: extractField(record, "lead_stage"),
    lead_score: (() => {
      const v = extractField(record, "lead_score");
      return v ? Number(v) : null;
    })(),
    platforms: extractField(record, "platforms"),
    outreach_state: extractField(record, "outreach_state"),
    how_they_like_to_buy_v2: extractField(record, "how_they_like_to_buy_v2"),
    whatsapp_last_inbound_message: extractField(record, "whatsapp_last_inbound_message"),
    whatsapp_last_inbound_date: extractField(record, "whatsapp_last_inbound_date"),
    generic_notes: extractField(record, "generic_notes"),
  };
}

async function fetchLeadsForSource(source: string): Promise<Lead[]> {
  const leads: Lead[] = [];
  let offset = 0;
  const limit = 100;

  while (true) {
    const response = await fetch(`${ATTIO_BASE}/objects/people/records/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ATTIO_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        limit,
        offset,
        filter: { lead_source: source },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(`Attio API error for source "${source}" at offset ${offset}: ${response.status} ${text}`);
      break;
    }

    const data = await response.json();
    const records = data.data || [];

    for (const record of records) {
      leads.push(recordToLead(record));
    }

    if (records.length < limit) break;
    offset += limit;
  }

  return leads;
}

async function fetchAllLeadsFromAttio(): Promise<Lead[]> {
  console.log("Fetching leads from Attio for all sources...");
  // Fetch all sources in parallel for speed
  const results = await Promise.all(
    LEAD_SOURCES.map((source) => fetchLeadsForSource(source))
  );
  const allLeads = results.flat();
  console.log(`Fetched ${allLeads.length} leads from Attio`);
  return allLeads;
}

async function fetchChannelsForEmail(email: string): Promise<Channel[]> {
  const url = `${SENDBIRD_BASE}/v3/group_channels?members_include_in=${encodeURIComponent(email)}&limit=20`;
  const response = await fetch(url, {
    headers: { "Api-Token": SENDBIRD_TOKEN },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Sendbird API error ${response.status}: ${text}`);
  }

  const data = await response.json();
  const rawChannels = data.channels || [];

  const channels: Channel[] = [];

  for (const ch of rawChannels) {
    // Fetch last 3 messages for each channel
    let recentMessages: Message[] = [];
    try {
      const msgUrl = `${SENDBIRD_BASE}/v3/group_channels/${encodeURIComponent(ch.channel_url)}/messages?message_ts=${Date.now()}&prev_limit=3&include=true`;
      const msgRes = await fetch(msgUrl, {
        headers: { "Api-Token": SENDBIRD_TOKEN },
      });
      if (msgRes.ok) {
        const msgData = await msgRes.json();
        recentMessages = (msgData.messages || []).map((m: any) => ({
          message_id: String(m.message_id),
          message: m.message || "",
          user_id: m.user?.user_id || m.user_id || "",
          created_at: m.created_at ? new Date(m.created_at).toISOString() : "",
        }));
      }
    } catch {
      // ignore message fetch errors
    }

    channels.push({
      name: ch.name || "Unnamed Channel",
      channel_url: ch.channel_url,
      members: (ch.members || []).map((m: any) => ({
        user_id: m.user_id,
        nickname: m.nickname || m.user_id,
      })),
      last_message: ch.last_message?.message || "",
      last_message_at: ch.last_message?.created_at
        ? new Date(ch.last_message.created_at).toISOString()
        : "",
      dashboard_link: `https://dashboard.sendbird.com/${SENDBIRD_APP_ID}/group-channels/${ch.channel_url}`,
      recent_messages: recentMessages,
    });
  }

  return channels;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // GET /api/leads — fetch all leads from Attio (cached 5 min)
  app.get("/api/leads", async (_req, res) => {
    try {
      let leads = cache.getLeads();
      if (!leads) {
        leads = await fetchAllLeadsFromAttio();
        cache.setLeads(leads);
      }
      res.json(leads);
    } catch (error: any) {
      console.error("Error fetching leads:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/leads/:email/channels — fetch Sendbird channels for a lead
  app.get("/api/leads/:email/channels", async (req, res) => {
    try {
      const email = decodeURIComponent(req.params.email);
      const channels = await fetchChannelsForEmail(email);
      res.json(channels);
    } catch (error: any) {
      console.error("Error fetching channels:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  // POST /api/channels/:channelUrl/messages — send a message via Sendbird
  app.post("/api/channels/:channelUrl/messages", async (req, res) => {
    try {
      const channelUrl = req.params.channelUrl;
      const { message } = req.body;

      if (!message || typeof message !== "string") {
        return res.status(400).json({ error: "Message is required" });
      }

      const url = `${SENDBIRD_BASE}/v3/group_channels/${encodeURIComponent(channelUrl)}/messages`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Api-Token": SENDBIRD_TOKEN,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message_type: "MESG",
          user_id: FREDDY_USER_ID,
          message,
          send_push: true,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Sendbird send error ${response.status}: ${text}`);
      }

      const result = await response.json();
      res.json({ success: true, message_id: result.message_id });
    } catch (error: any) {
      console.error("Error sending message:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  return httpServer;
}
