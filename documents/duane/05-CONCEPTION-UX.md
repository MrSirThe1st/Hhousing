# Conception UX

## Principes

- La recherche est l'écran principal du travail quotidien.
- Un dossier se lit d'un coup : étape actuelle, fiche, demandes, total engagé.
- Une seule action bleue par écran.
- Le bureau sert à saisir et à contrôler. Le mobile sert surtout à retrouver un dossier et à voir l'étape.
- Raccourci `Ctrl+K` : focus sur la recherche.

## Écran 1 — Connexion

Carte centrée. E-mail en autofocus. Mot de passe. Bouton « Se connecter ». Erreur en français si les identifiants sont faux.

## Écran 2 — Tableau de bord

Indicateurs :

- dossiers en cours ;
- dossiers bloqués ;
- demandes en attente d'approbation ;
- total des décaissements du jour.

Sous les indicateurs : dossiers bloqués par étape, et file des demandes à approuver.

Après connexion, le PC ouvre le tableau de bord. Le mobile ouvre la recherche.

## Écran 3 — Recherche

Champ unique : N° de dossier ou N° de demande. Dès que le numéro est reconnu, afficher :

- identité du dossier ;
- étape actuelle ;
- nombre de demandes ;
- montant engagé ;
- timeline ;
- tableau des demandes.

## Écran 4 — Détail du dossier

- Timeline horizontale des 11 étapes.
- Bouton « Valider l'étape », réservé au Service Import et à l'admin.
- Historique : date, agent, observation, état.
- Demandes liées et total engagé.
- Traçabilité : qui a fait quoi, et quand.
- Accès à l'impression et à une nouvelle demande.

## Écran 5 — Dossier

Champs : N° de dossier, date, importateur, marchandise, observation initiale. Le numéro et la date suffisent pour ouvrir le suivi. Brouillon possible.

## Écran 6 — Demande de fonds

- N° généré
- Date
- Bénéficiaire
- N° de dossier, prérempli si l'on vient du dossier
- Lignes ajoutables et retirables
- Total en chiffres
- Montant en lettres
- Enregistrer le brouillon, ou soumettre

## Écran 7 — Approbation

File à gauche, détail à droite sur desktop. Sur mobile, cartes empilées.

Statuts : Brouillon, Soumise, Approuvée, Rejetée, Payée.

Boutons selon le rôle : Approuver, Rejeter, Marquer comme payée. Chaque action ouvre une confirmation.

## Écran 8 — Impression

Deux aperçus :

- fiche de suivi, A4 paysage ;
- demande de fonds, A4 portrait.

## Écran 9 — Liste et filtres

Deux onglets : Dossiers, Demandes de fonds.

Filtres : statut, étape, date, bénéficiaire.

## Écran 10 — Utilisateurs

Liste des comptes, rôle, état actif. Matrice des droits. Réservé à l'admin.

## Parcours

### Rechercher

1. Le champ de recherche est actif.
2. L'agent tape `0842` ou `0157`.
3. Le dossier complet s'affiche.
4. Un clic ouvre le détail.

### Créer un dossier puis une demande

1. Créer le dossier.
2. Depuis le dossier, ouvrir « Nouvelle demande ».
3. Saisir les lignes. Le total et les lettres se mettent à jour.
4. Soumettre, après confirmation.

### Approuver puis payer

1. L'approbateur ouvre la demande soumise.
2. Il confirme l'approbation, ou le rejet avec motif.
3. Le caissier confirme le paiement.

## États à prévoir

- chargement ;
- aucun résultat ;
- erreur de saisie ;
- connexion instable, avec brouillon conservé ;
- action refusée pour le rôle courant ;
- confirmation avant action irréversible.
