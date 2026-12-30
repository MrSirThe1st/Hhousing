# Modèle de données

## Tables

### users

- id
- name
- email
- password
- role : `admin`, `service_import`, `approbateur`, `caissier`, `lecteur`
- actif
- timestamps

### dossiers

- id
- numero, unique, par exemple `0842`
- date_ouverture
- importateur, facultatif à la création
- marchandise, facultatif à la création
- observation
- etape_actuelle, de 1 à 11
- bloque, booléen
- timestamps

### etapes_suivi

Une ligne par étape et par dossier. Onze lignes sont créées avec le dossier.

- id
- dossier_id
- ordre, de 1 à 11
- code : `feri`, `t1`, `kanyaka`, `pris_en_charge`, `verification`, `inspecteur`, `receveur`, `banque`, `sorties`, `autre_service`, `autre_charge`
- statut : `a_venir`, `en_cours`, `terminee`
- date_etape
- agent_id
- observation
- timestamps

### demandes_fonds

- id
- numero, unique, par exemple `0157`
- dossier_id
- date_demande
- beneficiaire
- statut : `brouillon`, `soumise`, `approuvee`, `rejetee`, `payee`
- montant_total, calculé
- montant_en_lettres, calculé
- motif_rejet, facultatif
- soumis_par, approuve_par, paye_par
- soumis_le, approuve_le, paye_le
- timestamps

### lignes_demande

- id
- demande_fonds_id
- libelle
- montant
- ordre
- timestamps

### journal_actions

- id
- user_id
- dossier_id, facultatif
- demande_fonds_id, facultatif
- action
- details
- created_at

## Calculs

- Total d'une demande = somme des montants de ses lignes.
- Montant en lettres = conversion française du total, en dollars américains.
- Montant engagé d'un dossier = somme des demandes dont le statut est `soumise`, `approuvee` ou `payee`.
- Décaissement du jour = somme des demandes passées à `payee` à la date du jour.
- Étape actuelle = première étape non terminée. Si les onze sont terminées, le dossier est clos.

## Transitions autorisées

```text
brouillon -> soumise
soumise -> approuvee
soumise -> rejetee
rejetee -> brouillon
approuvee -> payee
```

Toute autre transition est refusée.

## Règles d'intégrité

- Une demande référence un dossier existant.
- Une ligne a un libellé et un montant strictement positif au moment de la soumission.
- Le numéro de demande n'est jamais réutilisé.
- Une demande `payee` n'est plus modifiable.
- La validation d'une étape termine l'étape en cours et ouvre la suivante.
