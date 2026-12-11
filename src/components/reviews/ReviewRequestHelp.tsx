import { ExternalLink } from 'lucide-react';

// Textes communs aux deux endroits où se règle la demande d'avis Google :
// ScanNOrder › Référencement et Réservations › Paramètres.

/** Comment récupérer le lien « laisser un avis » de sa fiche Google. */
export function GoogleReviewLinkSteps() {
  return (
    <>
      <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
        <li>
          Accédez à votre fiche d'établissement sur{' '}
          <a
            href="https://business.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            business.google.com
          </a>
          .
        </li>
        <li>Sélectionnez « Voir les avis », puis « Recevoir plus d'avis » (icône « Partager »).</li>
        <li>Sélectionnez « Copier » pour copier le lien vers les avis, puis collez-le ci-dessus.</li>
      </ol>
      <p className="text-xs text-muted-foreground">
        <a
          href="https://support.google.com/business/answer/16816815?hl=fr"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
        >
          Aide Google <ExternalLink className="h-3 w-3" />
        </a>
      </p>
    </>
  );
}

/** Règles d'envoi de la demande d'avis. */
export function ReviewRequestRules() {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
      <li>Envoyé environ 1 h 30 après la commande ou la fin de la réservation, entre 9 h et 21 h.</li>
      <li>Au plus une demande par client tous les 90 jours.</li>
      <li>Chaque e-mail contient un lien pour ne plus en recevoir.</li>
      <li>Tous les clients reçoivent la même demande, sans contrepartie : c'est la règle de Google sur les avis.</li>
    </ul>
  );
}
