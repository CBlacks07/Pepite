import { formatWhatsapp, whatsappChatLink } from '@/lib/phone';

/** Numéro WhatsApp cliquable (administration), ou mention « pas de numéro ». */
export function WhatsappLink({ number, text }: { number: string | null | undefined; text?: string }) {
  if (!number) return <div className="sub">Pas de numéro WhatsApp</div>;
  return (
    <a className="sub text-link" href={whatsappChatLink(number, text)} target="_blank" rel="noopener noreferrer">
      WhatsApp {formatWhatsapp(number)}
    </a>
  );
}
