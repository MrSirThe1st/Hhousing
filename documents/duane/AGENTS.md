# Instructions pour l'agent

Lire ce fichier avant toute modification. En cas de doute, lire aussi `03-INSTRUCTIONS-AGENT.md` et `02-CONTRAINTES.md`.

## Projet

Suivi Import est une application métier Laravel pour une agence en douane, activité import, à Lubumbashi. Elle remplace deux documents papier liés par le N° de dossier : la fiche de suivi et la demande de fonds en USD.

## Règles obligatoires

- Interface en français uniquement.
- Stack : Laravel, Livewire, Alpine.js, Tailwind CSS. Pas de nouvelle dépendance ni de nouvelle couche sans accord.
- Recherche globale toujours visible. Un N° de dossier ou de demande doit retrouver le dossier complet.
- Autorisation côté serveur selon le rôle persisté. Un lecteur ne modifie rien. Le Service Import saisit. L'approbateur approuve ou rejette. Le caissier marque comme payée. L'admin gère les comptes.
- Toute action irréversible demande une confirmation : approbation, rejet, paiement, suppression, validation d'étape.
- Traçabilité : enregistrer qui a fait quoi, et quand, sur chaque dossier.
- Montants en USD. Total et montant en lettres calculés automatiquement, jamais saisis à la main.
- Ne pas inventer de règle métier absente de ces documents. Signaler le manque au lieu de le combler en silence.
- Ne pas lancer de migration, de seed destructif, ni d'écriture sur une base réelle sans accord explicite.
- Ne jamais exposer de secret, mot de passe ou clé.

## Ordre de travail

Suivre `08-PLAN-DE-DEVELOPPEMENT.md`. Ne pas sauter une étape. À la fin de chaque étape, indiquer ce qui a été fait, ce qui a été vérifié, et ce qui reste ouvert.
