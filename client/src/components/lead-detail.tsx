import { useQuery } from "@tanstack/react-query";
import type { Lead, Channel } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { ExternalLink, MessageSquare, Phone, Mail, ShoppingBag, Star, Globe, FileText } from "lucide-react";
import { SiInstagram } from "react-icons/si";
import { ChannelCard } from "./channel-card";

interface LeadDetailProps {
  lead: Lead;
}

export function LeadDetail({ lead }: LeadDetailProps) {
  const { data: channels, isLoading: channelsLoading } = useQuery<Channel[]>({
    queryKey: ["/api/leads", lead.email, "channels"],
    enabled: !!lead.email,
    queryFn: async () => {
      const { apiRequest } = await import("@/lib/queryClient");
      const res = await apiRequest("GET", `/api/leads/${encodeURIComponent(lead.email)}/channels`);
      return res.json();
    },
  });

  const getInstagramUrl = (ig: string): string => {
    if (!ig) return "";
    if (ig.startsWith("http")) return ig;
    return `https://instagram.com/${ig.replace("@", "")}`;
  };

  return (
    <div className="bg-muted/10 px-6 py-4 space-y-4" data-testid={`detail-lead-${lead.record_id}`}>
      {/* Lead info grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        <InfoField
          icon={<Mail className="h-3.5 w-3.5" />}
          label="Email"
          value={lead.email}
        />
        <InfoField
          icon={<Phone className="h-3.5 w-3.5" />}
          label="Phone"
          value={lead.phone}
        />
        {lead.instagram && (
          <InfoField
            icon={<SiInstagram className="h-3.5 w-3.5" />}
            label="Instagram"
            value={
              <a
                href={getInstagramUrl(lead.instagram)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                {lead.instagram}
              </a>
            }
          />
        )}
        <InfoField
          icon={<ShoppingBag className="h-3.5 w-3.5" />}
          label="What They Sell"
          value={lead.what_they_sell}
        />
        <InfoField
          icon={<Star className="h-3.5 w-3.5" />}
          label="Est. Monthly Spend"
          value={
            lead.est_monthly_spend != null
              ? `£${lead.est_monthly_spend.toLocaleString()}`
              : ""
          }
        />
        <InfoField
          icon={<Globe className="h-3.5 w-3.5" />}
          label="Platforms"
          value={lead.platforms}
        />
        <InfoField label="How They Buy" value={lead.how_they_like_to_buy_v2} />
        <InfoField label="Outreach State" value={lead.outreach_state} />
        <InfoField label="Lead Score" value={lead.lead_score != null ? String(lead.lead_score) : ""} />
      </div>

      {/* Demand collected */}
      {lead.demand_collected && (
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground font-medium">Demand Collected</span>
          <p className="text-xs bg-card/50 rounded-md p-2 whitespace-pre-wrap">{lead.demand_collected}</p>
        </div>
      )}

      {/* WhatsApp last inbound */}
      {lead.whatsapp_last_inbound_message && (
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground font-medium">
            WhatsApp Last Inbound
            {lead.whatsapp_last_inbound_date && (
              <span className="ml-2 opacity-60">
                {new Date(lead.whatsapp_last_inbound_date).toLocaleDateString()}
              </span>
            )}
          </span>
          <p className="text-xs bg-card/50 rounded-md p-2 whitespace-pre-wrap">
            {lead.whatsapp_last_inbound_message}
          </p>
        </div>
      )}

      {/* Generic notes */}
      {lead.generic_notes && (
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground font-medium flex items-center gap-1">
            <FileText className="h-3 w-3" /> Notes
          </span>
          <p className="text-xs bg-card/50 rounded-md p-2 whitespace-pre-wrap">{lead.generic_notes}</p>
        </div>
      )}

      {/* Attio link */}
      <a
        href={`https://app.attio.com/fleek/person/${lead.record_id}/activity`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        data-testid={`link-attio-detail-${lead.record_id}`}
      >
        <ExternalLink className="h-3 w-3" />
        Open in Attio
      </a>

      {/* Sendbird Channels */}
      <div className="space-y-2 pt-2 border-t border-border/50">
        <div className="flex items-center gap-1.5">
          <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">Chat Channels</span>
        </div>

        {!lead.email ? (
          <p className="text-xs text-muted-foreground italic">No email — cannot look up channels</p>
        ) : channelsLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-20 w-full rounded-lg" />
          </div>
        ) : !channels || channels.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No channels found</p>
        ) : (
          <div className="space-y-2">
            {channels.map((ch) => (
              <ChannelCard key={ch.channel_url} channel={ch} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function InfoField({
  icon,
  label,
  value,
}: {
  icon?: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  if (!value) return null;
  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="text-xs">{value}</div>
    </div>
  );
}
