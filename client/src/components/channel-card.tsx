import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { Channel } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ExternalLink, Send, CheckCircle, AlertCircle, Users } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface ChannelCardProps {
  channel: Channel;
}

export function ChannelCard({ channel }: ChannelCardProps) {
  const [message, setMessage] = useState("");
  const { toast } = useToast();

  const sendMutation = useMutation({
    mutationFn: async (text: string) => {
      const res = await apiRequest("POST", `/api/channels/${encodeURIComponent(channel.channel_url)}/messages`, {
        message: text,
      });
      return res.json();
    },
    onSuccess: () => {
      toast({
        title: "Message sent",
        description: `Message sent to ${channel.name}`,
      });
      setMessage("");
      // Refresh channels to get updated last message
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to send",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const nonFreddyMembers = channel.members.filter(
    (m) => m.user_id !== "freddy@joinfleek.com"
  );

  const formatTime = (iso: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60000) return "just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return d.toLocaleDateString();
  };

  return (
    <div
      className="border border-border/60 rounded-lg bg-card/50 p-3 space-y-2"
      data-testid={`channel-${channel.channel_url}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium">{channel.name}</span>
            <a
              href={channel.dashboard_link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-primary transition-colors"
              data-testid={`link-sendbird-${channel.channel_url}`}
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex items-center gap-1 mt-0.5">
            <Users className="h-3 w-3 text-muted-foreground" />
            <span className="text-[11px] text-muted-foreground">
              {nonFreddyMembers.map((m) => m.nickname || m.user_id).join(", ")}
            </span>
          </div>
        </div>
        {channel.last_message_at && (
          <span className="text-[10px] text-muted-foreground">
            {formatTime(channel.last_message_at)}
          </span>
        )}
      </div>

      {/* Recent messages */}
      {channel.recent_messages && channel.recent_messages.length > 0 && (
        <div className="space-y-1 bg-background/50 rounded-md p-2">
          {channel.recent_messages.map((msg) => (
            <div key={msg.message_id} className="flex gap-2 text-[11px]">
              <span className="text-muted-foreground font-medium shrink-0">
                {msg.user_id === "freddy@joinfleek.com"
                  ? "Freddy"
                  : msg.user_id.split("@")[0] || msg.user_id}
                :
              </span>
              <span className="text-foreground/80 break-words min-w-0">
                {msg.message}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Message composer */}
      <div className="flex gap-2">
        <Textarea
          placeholder="Type a message..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="min-h-[32px] h-8 text-xs resize-none bg-background/50 border-border/60"
          rows={1}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (message.trim()) sendMutation.mutate(message.trim());
            }
          }}
          data-testid={`input-message-${channel.channel_url}`}
        />
        <Button
          size="sm"
          className="h-8 px-2.5 shrink-0"
          disabled={!message.trim() || sendMutation.isPending}
          onClick={() => {
            if (message.trim()) sendMutation.mutate(message.trim());
          }}
          data-testid={`button-send-${channel.channel_url}`}
        >
          {sendMutation.isPending ? (
            <span className="h-3.5 w-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>
    </div>
  );
}
