# Idée du projet

## Nom

**Suivi Import**

Agence en douane — activité import — Lubumbashi, République démocratique du Congo.

## Problème actuel

L'agence travaille avec deux documents papier, reliés uniquement par le N° de dossier.

### 1. Fiche de suivi du dossier

- N° de dossier
- Date
- Onze étapes, chacune avec date, agent et observation :
  1. FERI
  2. T1
  3. Kanyaka
  4. Pris en charge
  5. Vérification
  6. Inspecteur
  7. Receveur
  8. Banque
  9. Sorties
  10. Autre service
  11. Autre charge

### 2. Demande de fonds — Import, en USD

- N° de demande, par exemple `0157`
- Date
- Bénéficiaire
- N° de dossier
- Lignes d'intervention : libellé + montant, par exemple `Compte T1 : 400 $` et `Frais de Kanyaka : 60 $`
- Montant total en chiffres et en lettres
- Signatures : Service Import et Approbation

Plusieurs demandes de fonds peuvent être liées au même dossier.

## Ce que l'application doit changer

Un agent tape un N° de dossier ou un N° de demande dans une recherche toujours visible. Il obtient immédiatement :

- la fiche de suivi ;
- toutes les demandes de fonds liées ;
- le total des montants engagés ;
- l'étape actuelle.

Le papier reste la référence d'impression. L'écran sert à saisir vite, retrouver un dossier, suivre l'étape, et faire circuler l'argent avec un circuit clair.

## Utilisateurs

| Rôle | Travail principal |
| --- | --- |
| Admin | Comptes, rôles, accès à tout |
| Service Import | Créer les dossiers, valider les étapes, préparer et soumettre les demandes |
| Approbateur | Approuver ou rejeter une demande soumise |
| Caissier | Marquer une demande approuvée comme payée |
| Lecteur | Consulter, sans modifier |

Usage principal : PC au bureau. Usage secondaire : mobile, pour les agents sur le terrain.

## Écrans

1. Connexion
2. Tableau de bord
3. Recherche et résultat, écran principal
4. Détail d'un dossier
5. Création et édition d'un dossier
6. Création d'une demande de fonds
7. Circuit d'approbation
8. Impression PDF fidèle au papier, format A4
9. Liste et filtres
10. Utilisateurs et rôles

## Ce que le projet n'est pas

- Ce n'est pas un logiciel de comptabilité générale.
- Ce n'est pas un portail client pour l'importateur.
- Ce n'est pas une application multilingue.
- Ce n'est pas un outil de déclaration en douane connecté aux systèmes de l'État, sauf décision ultérieure explicite.
