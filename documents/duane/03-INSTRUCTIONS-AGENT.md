# Instructions que l'agent doit suivre

## Avant de coder

1. Lire `README.md`, `01-IDEE-DU-PROJET.md`, `02-CONTRAINTES.md` et `08-PLAN-DE-DEVELOPPEMENT.md`.
2. Travailler uniquement dans le dossier `documents/duane` du projet.
3. Ne pas modifier le dépôt Hhousing présent dans `/workspace`. Ce projet douane est distinct.
4. Ne commencer une étape que si la précédente est terminée ou explicitement reportée.
5. Si une règle métier manque, s'arrêter et la signaler. Ne pas inventer un circuit, un calcul ou un droit.

## Pendant le développement

- Écrire l'interface en français.
- Réutiliser les composants et les libellés déjà définis. Ne pas renommer un statut, une étape ou un rôle.
- Mettre l'autorisation dans le serveur : policy, middleware ou contrôle équivalent Laravel.
- Valider chaque formulaire avec des règles Laravel, et afficher l'erreur en français sous le champ.
- Calculer le total et le montant en lettres côté serveur. L'affichage Livewire peut anticiper le résultat, mais le serveur reste la référence.
- Enregistrer une ligne de traçabilité pour : création de dossier, validation d'étape, création de demande, soumission, approbation, rejet, paiement.
- Demander confirmation avant une action irréversible.
- Garder la recherche globale visible sur tous les écrans connectés.
- Prévoir un état de chargement et un message d'erreur clair.
- Sur mobile, ne pas couper les montants, les badges ni les titres.

## Ce qu'il ne faut pas faire

- Ajouter l'anglais dans l'interface.
- Ajouter un rôle non prévu.
- Permettre au Service Import d'approuver sa propre demande, sauf si l'admin agit.
- Permettre au caissier de payer une demande qui n'est pas approuvée.
- Modifier une demande déjà soumise, approuvée ou payée, sauf après un rejet qui la renvoie en correction.
- Supprimer une demande payée.
- Lancer `migrate:fresh`, un seed destructif, ou toute écriture sur une base de production.
- Committer un fichier `.env`, un mot de passe ou une clé.
- Présenter une vérification non exécutée comme réussie.

## À la fin de chaque étape

Rendre compte en français :

- fichiers créés ou modifiés ;
- comportement obtenu ;
- commandes de vérification réellement lancées et leur résultat ;
- points encore ouverts.

## Décisions encore ouvertes

Ces points ne sont pas tranchés. L'agent ne doit pas les figer seul :

- nom légal exact de l'agence à imprimer sur les PDF ;
- moteur de base de données de production ;
- délai exact au-delà duquel un dossier est considéré comme bloqué, si l'agence refuse les 3 jours ;
- conservation ou non des brouillons après une longue période ;
- besoin éventuel d'exporter autre chose que les deux PDF.
