import { User } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Un SMS reçu, tel qu'on le voit dans Messages sur iPhone. Couleurs fixes :
 * l'aperçu ne suit pas le thème du back-office.
 */
export const SmsPreview = ({
  senderName,
  parts,
  className,
}: {
  senderName: string;
  parts: { text: string; isLink: boolean }[];
  className?: string;
}) => (
  <div
    role="img"
    aria-label={`Exemple de SMS envoyé par ${senderName} : ${parts.map((part) => part.text).join("")}`}
    className={cn(
      "mx-auto w-full max-w-[300px] overflow-hidden rounded-[2rem] border-[6px] border-neutral-900 bg-white text-black shadow-sm",
      className,
    )}
    style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif" }}
  >
    <div className="flex flex-col items-center gap-1 border-b border-neutral-200 bg-neutral-100 px-3 pb-2 pt-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-400 text-white">
        <User className="h-6 w-6" />
      </div>
      <span className="text-xs">{senderName}</span>
    </div>

    <div className="min-h-[180px] px-3 pb-6 pt-3">
      <p className="text-center text-[10px] font-medium text-neutral-500">SMS</p>
      <p className="mb-2 text-center text-[10px] text-neutral-500">Aujourd'hui 19:42</p>

      <div className="relative ml-1.5 w-fit max-w-[88%]">
        <p className="rounded-[18px] bg-[#e9e9eb] px-3.5 py-2 text-[15px] leading-5 [overflow-wrap:anywhere]">
          {parts.map((part, index) => (
            part.isLink
              ? <span key={index} className="text-[#007aff] underline">{part.text}</span>
              : <span key={index}>{part.text}</span>
          ))}
        </p>
        {/* Pointe de la bulle, en bas à gauche. */}
        <svg className="absolute -left-1.5 bottom-0 h-5 w-5" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M6 0 V10 C6 15 4 18.5 0 20 C6 20.5 11 19 14 16 Z" fill="#e9e9eb" />
        </svg>
      </div>
    </div>
  </div>
);
