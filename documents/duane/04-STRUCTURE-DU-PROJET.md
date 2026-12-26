# Structure du projet

Le code Laravel sera créé dans ce même dossier `documents/duane`, au moment de l'étape 1. La documentation actuelle reste à la racine de ce dossier.

## Arborescence prévue

```text
duane/
├── AGENTS.md
├── README.md
├── 01-IDEE-DU-PROJET.md
├── 02-CONTRAINTES.md
├── 03-INSTRUCTIONS-AGENT.md
├── 04-STRUCTURE-DU-PROJET.md
├── 05-CONCEPTION-UX.md
├── 06-MODELE-DE-DONNEES.md
├── 07-ROLES-ET-CIRCUITS.md
├── 08-PLAN-DE-DEVELOPPEMENT.md
├── app/
│   ├── Enums/
│   │   ├── Role.php
│   │   ├── StatutDemande.php
│   │   └── EtapeDossier.php
│   ├── Livewire/
│   │   ├── Auth/Connexion.php
│   │   ├── TableauDeBord.php
│   │   ├── RechercheGlobale.php
│   │   ├── Dossiers/
│   │   │   ├── ListeDossiers.php
│   │   │   ├── DetailDossier.php
│   │   │   └── FormulaireDossier.php
│   │   ├── Demandes/
│   │   │   ├── ListeDemandes.php
│   │   │   ├── FormulaireDemande.php
│   │   │   └── CircuitApprobation.php
│   │   └── Utilisateurs/
│   │       └── GestionUtilisateurs.php
│   ├── Models/
│   │   ├── User.php
│   │   ├── Dossier.php
│   │   ├── EtapeSuivi.php
│   │   ├── DemandeFonds.php
│   │   ├── LigneDemande.php
│   │   └── JournalAction.php
│   ├── Policies/
│   ├── Services/
│   │   ├── MontantEnLettres.php
│   │   ├── RechercheDossier.php
│   │   └── Journalisation.php
│   └── Support/
├── database/
│   ├── migrations/
│   └── seeders/
├── resources/
│   ├── css/app.css
│   ├── js/app.js
│   └── views/
│       ├── components/
│       │   ├── layout/
│       │   ├── ui/
│       │   └── print/
│       ├── livewire/
│       └── pdf/
│           ├── fiche-suivi.blade.php
│           └── demande-fonds.blade.php
├── routes/web.php
└── tests/
    ├── Feature/
    └── Unit/
```

## Rôle de chaque zone

- `Livewire/` : écrans interactifs. La recherche globale vit dans le layout et reste montée sur toutes les pages connectées.
- `Services/MontantEnLettres.php` : conversion française du total USD.
- `Services/RechercheDossier.php` : recherche par N° de dossier, N° de demande, et éventuellement importateur ou bénéficiaire.
- `Policies/` : droits par rôle. L'interface masque un bouton seulement en plus du contrôle serveur.
- `resources/views/pdf/` : rendus A4 de la fiche et de la demande.
- `tests/` : calcul du total, conversion en lettres, droits, transitions de statut, recherche.

## Layout

- Invité : page de connexion seule.
- Connecté, desktop : barre latérale, barre de recherche, contenu.
- Connecté, mobile : recherche en haut, contenu, navigation en bas.

## Conventions

- Noms de classes en anglais technique Laravel si c'est l'usage du framework, libellés visibles en français.
- Les enums portent les valeurs métier stables : rôles, statuts, étapes.
- Une migration par changement de schéma, jamais une modification manuelle de la base.
- Les seeders de démonstration sont séparés des données réelles.
