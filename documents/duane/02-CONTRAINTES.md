# Contraintes

## Métier

- Le N° de dossier est la clé qui relie la fiche de suivi et les demandes de fonds.
- Une demande de fonds appartient à un seul dossier.
- Un dossier peut avoir plusieurs demandes.
- Les montants sont en dollars américains (USD).
- Les onze étapes sont fixes et toujours dans le même ordre.
- Une étape porte une date, un agent et une observation.
- Le montant engagé d'un dossier exclut les demandes en brouillon et les demandes rejetées.
- Un dossier est bloqué lorsqu'une étape est en cours depuis plus de 3 jours, ou lorsqu'une observation signale un blocage. Cette règle de 3 jours vient de la conception UX ; elle pourra être ajustée si l'agence donne un autre délai.
- La numérotation des demandes est séquentielle, sur 4 chiffres, par exemple `0157`.

## Langue et formats

- Interface, messages, PDF et libellés : français uniquement.
- Dates affichées : `JJ/MM/AAAA`.
- Montants : séparateur de milliers français, symbole `$`, par exemple `1 240 $`.
- Montant en lettres : français, en dollars américains. Exemple : `Quatre cent soixante dollars américains`.

## Technique

- Laravel
- Livewire
- Alpine.js
- Tailwind CSS
- Composants simples : cartes, tableaux, badges, modales, timelines, formulaires.
- Validation côté serveur.
- Autorisation côté serveur, jamais seulement dans l'interface.
- Pas de nouvelle dépendance sans accord.
- Base locale de développement uniquement, tant qu'aucune base réelle n'est désignée.

## UX

- Priorité à la vitesse de saisie : peu de clics, autofocus, raccourcis, clavier numérique pour les montants.
- Maximum 3 clics pour atteindre une information d'un dossier.
- Recherche globale toujours visible.
- Desktop : barre latérale bleu foncé, recherche en haut, contenu en cartes blanches sur fond gris clair.
- Mobile : recherche en haut, navigation en bas, cartes empilées.
- Statut indiqué par couleur, icône et texte.
- Contraste AA minimum.
- Cibles tactiles d'au moins 44 px.
- Navigation clavier complète.
- Connexion instable : états de chargement, brouillon local, messages d'erreur clairs.
- Confirmation avant approbation, rejet, paiement, suppression et validation d'étape.
- Retour immédiat après chaque action.
- Ton sobre, professionnel, adapté à un usage financier et administratif.

## Identité visuelle

- Bleu principal : `#1D4ED8`
- Bleu foncé : `#0F2A5C`
- Bleu clair : `#EFF6FF`
- Blanc : `#FFFFFF`
- Fond : `#F3F4F6`
- Bordures : `#E5E7EB`
- Texte secondaire : `#4B5563` sur fond gris, pour tenir le contraste AA. `#6B7280` reste acceptable sur fond blanc.
- Texte principal : `#111827`
- Vert : terminé, approuvé, payé
- Orange : en attente, en cours, soumis
- Rouge : rejeté, bloqué
- Gris : brouillon, étape à venir
- Le bleu reste la seule couleur d'action.
- Police : Inter ou équivalent sans-serif.
- Titre de page 24 px, section 18 px, texte 14 à 16 px, légende 12 px.

## Impression

- Format A4.
- En-tête de l'agence, Lubumbashi.
- Fiche de suivi en A4 paysage, pour garder les 11 colonnes lisibles.
- Demande de fonds en A4 portrait.
- Signatures présentes sur le document imprimé.
- Le rendu doit rester fidèle aux documents papier actuels.

## Sécurité et exploitation

- Session authentifiée obligatoire, sauf la page de connexion.
- Mots de passe hashés.
- Journal d'actions conservé.
- Aucune suppression silencieuse d'un dossier ou d'une demande déjà engagée.
- Les secrets restent hors du dépôt.
