import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Lead } from "@shared/schema";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";
import {
  RefreshCw,
  Search,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { SiInstagram } from "react-icons/si";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { LeadDetail } from "@/components/lead-detail";

// Pipeline stage config (in order)
const PIPELINE_STAGES = [
  "New",
  "Contacted",
  "Replied",
  "Replied - interested",
  "Call booked",
  "Demand collected",
  "Added to chat with suppliers",
  "Placed order",
] as const;

const DEMAND_COLLECTED_SUBSTAGES = [
  "Demand collected - Video call with supplier",
  "Demand collected - Add to chat with suppliers",
  "Demand collected - Bundle",
];

// Hidden from KPI cards
const HIDDEN_STAGES = [
  "Disqualified",
  "Replied - not interested",
  "Replied - TBC",
  "Account management",
];

function getStageColor(stage: string): string {
  if (stage === "New") return "bg-gray-500/15 text-gray-400 border-gray-500/20";
  if (stage === "Contacted") return "bg-blue-500/15 text-blue-400 border-blue-500/20";
  if (stage.startsWith("Replied")) return "bg-amber-500/15 text-amber-400 border-amber-500/20";
  if (stage === "Call booked") return "bg-purple-500/15 text-purple-400 border-purple-500/20";
  if (stage.startsWith("Demand collected")) return "bg-teal-500/15 text-teal-300 border-teal-500/20";
  if (stage === "Added to chat with suppliers") return "bg-green-500/15 text-green-400 border-green-500/20";
  if (stage === "Placed order") return "bg-emerald-500/15 text-emerald-300 border-emerald-500/20";
  if (stage === "Disqualified") return "bg-red-500/15 text-red-400 border-red-500/20";
  return "bg-gray-500/15 text-gray-400 border-gray-500/20";
}

function getKpiCardColor(stage: string): string {
  if (stage === "New") return "border-gray-500/30 hover:border-gray-500/50";
  if (stage === "Contacted") return "border-blue-500/30 hover:border-blue-500/50";
  if (stage.startsWith("Replied")) return "border-amber-500/30 hover:border-amber-500/50";
  if (stage === "Call booked") return "border-purple-500/30 hover:border-purple-500/50";
  if (stage === "Demand collected") return "border-teal-500/30 hover:border-teal-500/50";
  if (stage === "Added to chat with suppliers") return "border-green-500/30 hover:border-green-500/50";
  if (stage === "Placed order") return "border-emerald-500/30 hover:border-emerald-500/50";
  return "border-gray-500/30";
}

function getKpiDot(stage: string): string {
  if (stage === "New") return "bg-gray-400";
  if (stage === "Contacted") return "bg-blue-400";
  if (stage.startsWith("Replied")) return "bg-amber-400";
  if (stage === "Call booked") return "bg-purple-400";
  if (stage === "Demand collected") return "bg-teal-400";
  if (stage === "Added to chat with suppliers") return "bg-green-400";
  if (stage === "Placed order") return "bg-emerald-400";
  return "bg-gray-400";
}

function normalizeStageForKpi(stage: string): string {
  if (DEMAND_COLLECTED_SUBSTAGES.includes(stage)) return "Demand collected";
  return stage;
}

type SortField = "name" | "lead_stage" | "lead_source" | "est_monthly_spend" | "platforms" | "what_they_sell" | "lead_score";
type SortDir = "asc" | "desc";

export default function Pipeline() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStages, setSelectedStages] = useState<string[]>([]);
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [expandedLead, setExpandedLead] = useState<string | null>(null);
  const [stageDropdownOpen, setStageDropdownOpen] = useState(false);
  const [sourceDropdownOpen, setSourceDropdownOpen] = useState(false);

  const { data: leads, isLoading, refetch, isFetching } = useQuery<Lead[]>({
    queryKey: ["/api/leads"],
  });

  // Compute stage counts for KPI cards
  const stageCounts = useMemo(() => {
    if (!leads) return {};
    const counts: Record<string, number> = {};
    for (const stage of PIPELINE_STAGES) {
      counts[stage] = 0;
    }
    for (const lead of leads) {
      const norm = normalizeStageForKpi(lead.lead_stage);
      if (norm in counts) {
        counts[norm]++;
      }
    }
    return counts;
  }, [leads]);

  // Get unique sources
  const uniqueSources = useMemo(() => {
    if (!leads) return [];
    const sources = new Set<string>();
    for (const lead of leads) {
      if (lead.lead_source) sources.add(lead.lead_source);
    }
    return Array.from(sources).sort();
  }, [leads]);

  // Get unique stages for filter
  const uniqueStages = useMemo(() => {
    if (!leads) return [];
    const stages = new Set<string>();
    for (const lead of leads) {
      if (lead.lead_stage) stages.add(lead.lead_stage);
    }
    return Array.from(stages).sort();
  }, [leads]);

  // Filter and sort leads
  const filteredLeads = useMemo(() => {
    if (!leads) return [];
    let result = leads;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q)
      );
    }

    if (selectedStages.length > 0) {
      result = result.filter((l) => {
        // If "Demand collected" is selected, include all sub-stages
        if (selectedStages.includes("Demand collected")) {
          if (DEMAND_COLLECTED_SUBSTAGES.includes(l.lead_stage)) return true;
          if (l.lead_stage === "Demand collected") return true;
        }
        return selectedStages.includes(l.lead_stage);
      });
    }

    if (selectedSources.length > 0) {
      result = result.filter((l) => selectedSources.includes(l.lead_source));
    }

    // Sort
    result = [...result].sort((a, b) => {
      let aVal: string | number | null = null;
      let bVal: string | number | null = null;

      switch (sortField) {
        case "name":
          aVal = a.name.toLowerCase();
          bVal = b.name.toLowerCase();
          break;
        case "lead_stage":
          aVal = a.lead_stage;
          bVal = b.lead_stage;
          break;
        case "lead_source":
          aVal = a.lead_source;
          bVal = b.lead_source;
          break;
        case "est_monthly_spend":
          aVal = a.est_monthly_spend ?? -1;
          bVal = b.est_monthly_spend ?? -1;
          break;
        case "platforms":
          aVal = a.platforms;
          bVal = b.platforms;
          break;
        case "what_they_sell":
          aVal = a.what_they_sell;
          bVal = b.what_they_sell;
          break;
        case "lead_score":
          aVal = a.lead_score ?? -1;
          bVal = b.lead_score ?? -1;
          break;
      }

      if (aVal === null || bVal === null) return 0;
      if (aVal < bVal) return sortDir === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

    return result;
  }, [leads, searchQuery, selectedStages, selectedSources, sortField, sortDir]);

  const activeFilterCount =
    selectedStages.length + selectedSources.length + (searchQuery ? 1 : 0);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const handleKpiClick = (stage: string) => {
    setSelectedStages((prev) =>
      prev.includes(stage) ? prev.filter((s) => s !== stage) : [stage]
    );
  };

  const clearFilters = () => {
    setSelectedStages([]);
    setSelectedSources([]);
    setSearchQuery("");
  };

  const handleRefresh = () => {
    // Clear cache and refetch
    apiRequest("GET", "/api/leads").then(() => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
    });
    refetch();
  };

  const toggleStage = (stage: string) => {
    setSelectedStages((prev) =>
      prev.includes(stage) ? prev.filter((s) => s !== stage) : [...prev, stage]
    );
  };

  const toggleSource = (source: string) => {
    setSelectedSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source]
    );
  };

  const getInstagramUrl = (ig: string): string => {
    if (!ig) return "";
    if (ig.startsWith("http")) return ig;
    return `https://instagram.com/${ig.replace("@", "")}`;
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field)
      return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3" />
    ) : (
      <ArrowDown className="h-3 w-3" />
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Top bar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-background/80 backdrop-blur-sm shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-base font-semibold" data-testid="text-page-title">
            Pipeline
          </h1>
          {leads && (
            <span className="text-xs text-muted-foreground" data-testid="text-lead-count">
              {filteredLeads.length} of {leads.length} leads
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search leads..."
              className="pl-8 h-8 w-56 text-sm bg-card border-card-border"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="input-search"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isFetching}
            className="h-8"
            data-testid="button-refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-auto p-5 space-y-4">
        {/* KPI Cards */}
        <div className="flex gap-2 overflow-x-auto pb-1" data-testid="kpi-cards">
          {isLoading
            ? Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-32 shrink-0 rounded-lg" />
              ))
            : PIPELINE_STAGES.map((stage) => (
                <button
                  key={stage}
                  onClick={() => handleKpiClick(stage)}
                  className={`shrink-0 rounded-lg border px-3 py-2 text-left transition-all cursor-pointer
                    ${getKpiCardColor(stage)}
                    ${
                      selectedStages.includes(stage)
                        ? "ring-1 ring-primary/40 bg-primary/5"
                        : "bg-card hover:bg-card/80"
                    }`}
                  data-testid={`kpi-card-${stage.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <div className={`h-1.5 w-1.5 rounded-full ${getKpiDot(stage)}`} />
                    <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                      {stage}
                    </span>
                  </div>
                  <span className="text-lg font-semibold">
                    {stageCounts[stage] ?? 0}
                  </span>
                </button>
              ))}
        </div>

        {/* Filter bar */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Stage filter */}
          <div className="relative">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => {
                setStageDropdownOpen(!stageDropdownOpen);
                setSourceDropdownOpen(false);
              }}
              data-testid="button-filter-stage"
            >
              Stage
              {selectedStages.length > 0 && (
                <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
                  {selectedStages.length}
                </Badge>
              )}
              <ChevronDown className="h-3 w-3" />
            </Button>
            {stageDropdownOpen && (
              <div className="absolute top-full left-0 mt-1 z-50 bg-popover border border-popover-border rounded-md shadow-lg p-1 min-w-[200px]">
                {uniqueStages.map((stage) => (
                  <button
                    key={stage}
                    className={`w-full text-left px-2 py-1.5 text-xs rounded hover:bg-accent flex items-center gap-2 ${
                      selectedStages.includes(stage) ? "bg-accent" : ""
                    }`}
                    onClick={() => toggleStage(stage)}
                    data-testid={`filter-stage-${stage}`}
                  >
                    <div
                      className={`h-3 w-3 rounded border flex items-center justify-center ${
                        selectedStages.includes(stage)
                          ? "bg-primary border-primary"
                          : "border-input"
                      }`}
                    >
                      {selectedStages.includes(stage) && (
                        <svg
                          className="h-2 w-2 text-primary-foreground"
                          viewBox="0 0 12 12"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M2 6l3 3 5-5" />
                        </svg>
                      )}
                    </div>
                    {stage}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Source filter */}
          <div className="relative">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => {
                setSourceDropdownOpen(!sourceDropdownOpen);
                setStageDropdownOpen(false);
              }}
              data-testid="button-filter-source"
            >
              Source
              {selectedSources.length > 0 && (
                <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
                  {selectedSources.length}
                </Badge>
              )}
              <ChevronDown className="h-3 w-3" />
            </Button>
            {sourceDropdownOpen && (
              <div className="absolute top-full left-0 mt-1 z-50 bg-popover border border-popover-border rounded-md shadow-lg p-1 min-w-[200px]">
                {uniqueSources.map((source) => (
                  <button
                    key={source}
                    className={`w-full text-left px-2 py-1.5 text-xs rounded hover:bg-accent flex items-center gap-2 ${
                      selectedSources.includes(source) ? "bg-accent" : ""
                    }`}
                    onClick={() => toggleSource(source)}
                    data-testid={`filter-source-${source}`}
                  >
                    <div
                      className={`h-3 w-3 rounded border flex items-center justify-center ${
                        selectedSources.includes(source)
                          ? "bg-primary border-primary"
                          : "border-input"
                      }`}
                    >
                      {selectedSources.includes(source) && (
                        <svg
                          className="h-2 w-2 text-primary-foreground"
                          viewBox="0 0 12 12"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M2 6l3 3 5-5" />
                        </svg>
                      )}
                    </div>
                    {source}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeFilterCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
              data-testid="button-clear-filters"
            >
              <X className="h-3 w-3" />
              Clear {activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""}
            </Button>
          )}
        </div>

        {/* Close dropdowns on outside click */}
        {(stageDropdownOpen || sourceDropdownOpen) && (
          <div
            className="fixed inset-0 z-40"
            onClick={() => {
              setStageDropdownOpen(false);
              setSourceDropdownOpen(false);
            }}
          />
        )}

        {/* Leads Table */}
        <div className="border border-border rounded-lg overflow-hidden bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="leads-table">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="w-8 px-3 py-2" />
                  <HeaderCell field="name" label="Name" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <HeaderCell field="lead_stage" label="Stage" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <HeaderCell field="lead_source" label="Source" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <HeaderCell field="est_monthly_spend" label="Est. Spend" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <HeaderCell field="platforms" label="Platforms" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <HeaderCell field="what_they_sell" label="What They Sell" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <HeaderCell field="lead_score" label="Score" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-3 py-2 text-xs font-medium text-muted-foreground text-left">
                    Links
                  </th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 10 }).map((_, i) => (
                    <tr key={i} className="border-b border-border/50">
                      <td className="px-3 py-2"><Skeleton className="h-4 w-4" /></td>
                      <td className="px-3 py-2"><Skeleton className="h-4 w-24" /></td>
                      <td className="px-3 py-2"><Skeleton className="h-5 w-20" /></td>
                      <td className="px-3 py-2"><Skeleton className="h-4 w-28" /></td>
                      <td className="px-3 py-2"><Skeleton className="h-4 w-16" /></td>
                      <td className="px-3 py-2"><Skeleton className="h-4 w-20" /></td>
                      <td className="px-3 py-2"><Skeleton className="h-4 w-32" /></td>
                      <td className="px-3 py-2"><Skeleton className="h-4 w-10" /></td>
                      <td className="px-3 py-2"><Skeleton className="h-4 w-12" /></td>
                    </tr>
                  ))
                ) : filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-8 text-center text-muted-foreground text-sm">
                      No leads found
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => (
                    <LeadRow
                      key={lead.record_id}
                      lead={lead}
                      isExpanded={expandedLead === lead.record_id}
                      onToggle={() =>
                        setExpandedLead(
                          expandedLead === lead.record_id ? null : lead.record_id
                        )
                      }
                      getInstagramUrl={getInstagramUrl}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function HeaderCell({
  field,
  label,
  sortField,
  sortDir,
  onSort,
}: {
  field: SortField;
  label: string;
  sortField: SortField;
  sortDir: SortDir;
  onSort: (f: SortField) => void;
}) {
  return (
    <th className="px-3 py-2 text-left">
      <button
        className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        onClick={() => onSort(field)}
        data-testid={`sort-${field}`}
      >
        {label}
        {sortField === field ? (
          sortDir === "asc" ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" />
        )}
      </button>
    </th>
  );
}

function LeadRow({
  lead,
  isExpanded,
  onToggle,
  getInstagramUrl,
}: {
  lead: Lead;
  isExpanded: boolean;
  onToggle: () => void;
  getInstagramUrl: (ig: string) => string;
}) {
  return (
    <>
      <tr
        className={`border-b border-border/50 cursor-pointer transition-colors hover:bg-muted/20 ${
          isExpanded ? "bg-muted/30" : ""
        }`}
        onClick={onToggle}
        data-testid={`row-lead-${lead.record_id}`}
      >
        <td className="px-3 py-2 text-muted-foreground">
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </td>
        <td className="px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-sm whitespace-nowrap" data-testid={`text-name-${lead.record_id}`}>
              {lead.name || "—"}
            </span>
            {lead.instagram && (
              <a
                href={getInstagramUrl(lead.instagram)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-muted-foreground hover:text-pink-400 transition-colors"
                data-testid={`link-instagram-${lead.record_id}`}
              >
                <SiInstagram className="h-3 w-3" />
              </a>
            )}
          </div>
        </td>
        <td className="px-3 py-2">
          {lead.lead_stage && (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${getStageColor(
                lead.lead_stage
              )}`}
              data-testid={`badge-stage-${lead.record_id}`}
            >
              {lead.lead_stage}
            </span>
          )}
        </td>
        <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">
          {lead.lead_source}
        </td>
        <td className="px-3 py-2 text-xs font-medium whitespace-nowrap">
          {lead.est_monthly_spend != null
            ? `£${lead.est_monthly_spend.toLocaleString()}`
            : "—"}
        </td>
        <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">
          {lead.platforms || "—"}
        </td>
        <td className="px-3 py-2 text-xs text-muted-foreground max-w-[200px] truncate">
          {lead.what_they_sell
            ? lead.what_they_sell.length > 50
              ? lead.what_they_sell.slice(0, 50) + "…"
              : lead.what_they_sell
            : "—"}
        </td>
        <td className="px-3 py-2 text-xs font-medium text-center">
          {lead.lead_score != null ? lead.lead_score : "—"}
        </td>
        <td className="px-3 py-2">
          <a
            href={`https://app.attio.com/fleek/person/${lead.record_id}/activity`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-muted-foreground hover:text-primary transition-colors"
            data-testid={`link-attio-${lead.record_id}`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </td>
      </tr>
      {isExpanded && (
        <tr className="border-b border-border/50">
          <td colSpan={9} className="p-0">
            <LeadDetail lead={lead} />
          </td>
        </tr>
      )}
    </>
  );
}
