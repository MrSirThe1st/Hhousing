# Communications d’entrée dans les lieux

## Configuration

- Définir `NOTIFICATION_DEFAULT_CHANNELS=email,whatsapp` pour activer les deux canaux. Par défaut, seul l’e-mail est actif. Resend utilise `RESEND_API_KEY` et `RESEND_FROM_EMAIL` ainsi que l’identité de la marque de l’organisation.
- Configurer `TENANT_INVITATION_RETRY_SECRET` côté serveur avant les premiers envois. Utiliser une valeur aléatoire dédiée de 32 octets au minimum encodée en hexadécimal, identique sur toutes les instances. Conserver la même valeur pendant la durée de validité des invitations (sept jours). Sans cette clé, les liens aléatoires classiques fonctionnent mais ne peuvent pas être reconstitués pour un renvoi ciblé. La rotation ne révoque pas les liens existants.
- Définir `MOBILE_TENANT_INVITE_URL_BASE` sur la page HTTPS d’activation `/invite`. Par défaut, elle utilise `NEXT_PUBLIC_APP_URL`. Pour une marque partenaire disposant de sa propre URL d’application, la page de cette marque est prioritaire.
- Laisser `TENANT_APP_DOWNLOAD_URL`, `NEXT_PUBLIC_TENANT_APP_STORE_URL` et `NEXT_PUBLIC_TENANT_PLAY_STORE_URL` vides avant publication. Utiliser ensuite des fiches officielles HTTPS ou, à défaut, un lien public HTTPS de distribution directe. Ces liens sont publics au moment de la compilation. Ne pas y placer de secret. Vérifier les destinations avant publication.
- Pour Meta, conserver `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, les modèles existants `WHATSAPP_TENANT_INVITATION_TEMPLATE` et `WHATSAPP_LEASE_DOCUMENTS_TEMPLATE` et leurs langues. Les confirmations utilisent les deux modèles supplémentaires ci-dessous. Laisser leurs variables vides jusqu’à approbation. Un modèle absent désactive uniquement l’envoi correspondant.

## Modèles à soumettre à Meta

Catégorie proposée **Utility**, langue **fr**, corps seul, paramètres texte positionnels. Associer chaque variable au nom approuvé dans le compte WhatsApp Business.

### Compte actif — WHATSAPP_MOVE_IN_TEMPLATE=lease_move_in_v1

> Bonjour {{1}}, {{2}} confirme l’activation de votre bail pour {{3}}. Ouvrez Mon Espace avec vos identifiants habituels pour consulter votre bail.

1. Nom complet du locataire
2. Nom de l’organisation gestionnaire
3. Nom du bien et numéro de l’unité

### Compte à activer — WHATSAPP_MOVE_IN_ACTIVATION_TEMPLATE=lease_move_in_activation_v1

> Bonjour {{1}}, {{2}} confirme l’activation de votre bail pour {{3}}. Activez votre compte Mon Espace avec ce lien personnel {{4}}. Ne le partagez pas.

Les trois premiers paramètres sont identiques. Le quatrième est le lien HTTPS d’activation contenant le jeton temporaire. Utiliser uniquement des données fictives lors de la demande d’approbation.

## Exploitation

La création d’une fiche, les imports historiques et les brouillons restent silencieux. L’envoi manuel d’un brouillon reste possible. À l’import d’un contrat rattaché au bail, cocher « Bail signé » uniquement pour la copie signée à partager. Si le bail est en attente, l’envoi attend son activation. Aucun ancien fichier n’est classé automatiquement.

L’e-mail reprend les informations du bail, le calendrier de paiement et le solde comptabilisé du dépôt dans la devise du bail. En l’absence de coordonnées de règlement dédiées, il invite à contacter le gestionnaire.

La migration 0053 a activé le drapeau WhatsApp par défaut. Pour le numéro de téléphone ordinaire, confirmer l’accord du locataire dans sa fiche ou dans le parcours d’entrée. La confirmation est liée à l’organisation, au locataire et au numéro. Un refus enregistré bloque l’envoi.

« Accepté par le prestataire » indique la prise en charge de la demande. Les accusés WhatsApp restent suivis dans l’historique existant. Utiliser « Réessayer » sur le canal en échec. Une tentative interrompue après sa réservation et avant l’enregistrement du résultat nécessite une vérification auprès du prestataire avant tout renvoi manuel.
