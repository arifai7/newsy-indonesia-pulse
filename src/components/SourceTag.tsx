import { ExternalLink } from "lucide-react";

const SOURCE_COLORS: Record<string, string> = {
  "CNBC Indonesia": "text-muted-foreground",
  "Kontan": "text-muted-foreground",
  "Bisnis.com": "text-muted-foreground",
};

interface SourceTagProps {
  source: string;
  url: string;
}

export function SourceTag({ source, url }: SourceTagProps) {
  const color = SOURCE_COLORS[source] || "text-muted-foreground";
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center gap-1 text-xs font-medium ${color} hover:underline underline-offset-2`}
    >
      {source}
      <ExternalLink size={10} />
    </a>
  );
}
