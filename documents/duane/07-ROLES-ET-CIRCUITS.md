# Rôles et circuits

## Droits

| Action | Admin | Service Import | Approbateur | Caissier | Lecteur |
| --- | --- | --- | --- | --- | --- |
| Consulter dossiers et demandes | Oui | Oui | Oui | Oui | Oui |
| Créer ou modifier un dossier | Oui | Oui | Non | Non | Non |
| Valider une étape | Oui | Oui | Non | Non | Non |
| Créer ou soumettre une demande | Oui | Oui | Non | Non | Non |
| Approuver ou rejeter | Oui | Non | Oui | Non | Non |
| Marquer comme payée | Oui | Non | Non | Oui | Non |
| Gérer les utilisateurs | Oui | Non | Non | Non | Non |
| Imprimer | Oui | Oui | Oui | Oui | Oui |

## Circuit d'une demande

1. Le Service Import crée un brouillon.
2. Il soumet la demande. Elle passe à `soumise`.
3. L'approbateur approuve ou rejette.
4. En cas de rejet, le Service Import corrige et peut soumettre à nouveau.
5. En cas d'approbation, le caissier paie.
6. Le statut `payee` clôt la demande.

## Circuit d'un dossier

1. Le Service Import crée le dossier. L'étape FERI passe en cours.
2. Chaque validation termine l'étape en cours et ouvre la suivante.
3. La validation enregistre la date, l'agent et l'observation.
4. Les demandes de fonds peuvent être créées à tout moment tant que le dossier existe.
5. Le dossier est clos lorsque l'étape Autre charge est terminée.

## Confirmations obligatoires

- Valider l'étape
- Soumettre une demande
- Approuver
- Rejeter
- Marquer comme payée
- Supprimer un brouillon

## Traçabilité minimale

Chaque événement indique l'utilisateur, l'action, le dossier ou la demande, et l'heure.

Événements à journaliser :

- création du dossier ;
- validation d'une étape ;
- création d'une demande ;
- soumission ;
- approbation ;
- rejet, avec motif ;
- paiement.
