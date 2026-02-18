import { ExternalLink } from "lucide-react";

const SOURCE_COLORS: Record<string, string> = {
  "CNBC Indonesia": "text-red-400",
  "Kontan": "text-orange-400",
  "Bisnis.com": "text-blue-400",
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
