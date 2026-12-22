# Plan de développement

Le développement commence seulement après validation de cette documentation. Chaque étape se termine par une vérification réelle. On ne passe pas à la suivante avec une étape incomplète.

## Étape 0 — Documentation

État : faite. Les fichiers de ce dossier décrivent le projet, les contraintes, les consignes agent et la structure.

## Étape 1 — Socle Laravel

- Installer PHP, Composer, puis créer le projet Laravel dans ce dossier, sans effacer la documentation.
- Ajouter Livewire, Alpine.js et Tailwind CSS.
- Configurer la locale `fr`, le fuseau `Africa/Lubumbashi`, et une base locale de développement.
- Vérifier que la page d'accueil Laravel répond.

## Étape 2 — Authentification et rôles

- Connexion en français.
- Rôles persistés.
- Middleware et policies.
- Comptes de démonstration locaux, un par rôle.
- Vérifier qu'un lecteur ne peut pas ouvrir les actions d'écriture.

## Étape 3 — Base de données

- Migrations des tables décrites dans `06-MODELE-DE-DONNEES.md`.
- Modèles, relations, enums.
- Seeder de démonstration : quelques dossiers, demandes et étapes.
- Vérifier les relations dossier → étapes et dossier → demandes.

## Étape 4 — Layout et design system

- Layout desktop et mobile.
- Couleurs, boutons, champs, badges, tableaux, modales.
- Recherche globale visible dans le layout.
- Vérifier le contraste et les libellés français.

## Étape 5 — Dossiers et étapes

- Création, édition, détail.
- Onze étapes créées avec le dossier.
- Validation d'étape avec confirmation et journal.
- Vérifier l'ordre FERI → Autre charge.

## Étape 6 — Recherche

- Recherche par N° de dossier et N° de demande.
- Résultat complet : fiche, demandes, total engagé, étape actuelle.
- Vérifier `0842` et `0157` sur les données de démonstration.

## Étape 7 — Demandes de fonds

- Formulaire à lignes dynamiques.
- Total et montant en lettres.
- Brouillon et soumission.
- Vérifier l'exemple 400 $ + 60 $ = 460 $, « Quatre cent soixante dollars américains ».

## Étape 8 — Approbation et paiement

- Transitions de statut.
- Confirmations.
- Droits séparés entre approbateur et caissier.
- Vérifier qu'une demande non approuvée ne peut pas être payée.

## Étape 9 — Tableau de bord, listes, impression

- Indicateurs du tableau de bord.
- Filtres.
- PDF A4 de la fiche et de la demande.
- Vérifier le rendu imprimé.

## Étape 10 — Utilisateurs

- Liste, création, changement de rôle, activation.
- Réservé à l'admin.
- Vérifier qu'un autre rôle ne peut pas modifier un compte.

## Étape 11 — Finitions

- États de chargement, erreurs, hors ligne côté brouillon.
- Tests Feature des droits, de la recherche, du calcul et des transitions.
- Relecture mobile des écrans recherche, dossier et approbation.

## Hors de ce plan, tant que ce n'est pas demandé

- Mise en production
- Connexion à un système douanier externe
- Application mobile native
- Comptabilité générale
