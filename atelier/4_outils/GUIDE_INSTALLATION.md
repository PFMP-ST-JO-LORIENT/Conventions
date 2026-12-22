# Mettre en ligne l'application gratuitement

Durée : environ 20 minutes, une seule fois. Vous n'avez rien à programmer.

À la fin, vous aurez :
- **un lien unique** (par exemple `https://lycee-xxx.github.io/conventions`) à donner à tout le monde ;
- une base de données commune, à jour en temps réel ;
- un compte par personne : adultes avec e-mail et mot de passe, élèves et professeurs avec identifiant nom.initiale et date de naissance (JJMMAAAA), vie scolaire avec viescolaire / viescolaire.

Utilisez de préférence **l'adresse e-mail professionnelle du lycée** pour les deux comptes ci-dessous (Supabase et GitHub). Ainsi, ils restent au lycée si vous changez de poste.

---

## Étape 1 · Créer la base de données (Supabase)

1. Allez sur **supabase.com**, cliquez sur **Start your project**, puis créez un compte gratuit.
2. Cliquez sur **New project**.
   - **Name** : `conventions-stage`
   - **Database password** : cliquez sur *Generate a password* et notez-le en lieu sûr. Vous n'en aurez pas besoin au quotidien.
   - **Region** : choisissez **Paris** (Europe West 3 / eu-west-3), ou à défaut Frankfurt.
   - Offre : **Free**.
3. Attendez environ 2 minutes que le projet soit prêt.

### 1 bis · Installer les tables et les règles de sécurité

1. Dans le menu de gauche, ouvrez **SQL Editor**, puis **New query**.
2. Ouvrez le fichier `supabase.sql`, copiez **tout** son contenu et collez-le.
3. **Tout en bas**, remplacez `ADRESSE.ADMIN@exemple.fr` par **votre** adresse e-mail. C'est elle qui deviendra administratrice.
4. Cliquez sur **Run**. Le message attendu est « Success. No rows returned ».

### 1 ter · Deux réglages de connexion

Dans le menu **Authentication** :
1. **Sign In / Providers** (ou *Providers* › *Email*) : désactivez **Confirm email**, puis enregistrez.
   Les élèves n'ont pas d'adresse e-mail. Sans ce réglage, ils ne pourraient pas créer leur compte.
2. **URL Configuration** › **Site URL** : vous mettrez ici le lien de l'application à l'étape 3.

### 1 quater · Récupérer l'adresse et la clé publique

Ouvrez **Project Settings** (roue dentée), puis **API** (ou **Data API** et **API Keys**). Notez :
- **Project URL**, par exemple `https://abcdefgh.supabase.co` ;
- la clé **anon public** (ou **publishable**), une longue suite de caractères.

Ces deux informations ne sont pas secrètes : elles sont faites pour être dans la page. La **service_role** (ou *secret*), elle, **ne doit jamais** être donnée à personne, ni mise dans l'application.

---

## Étape 2 · Ranger le programme (GitHub)

1. Allez sur **github.com** et créez un compte gratuit.
2. Allez sur **claude.ai/connect-github** et autorisez Claude.
3. Sur GitHub, cliquez sur **New repository**.
   - Nom : `conventions`
   - **Public** : c'est obligatoire pour la page gratuite. Le dépôt ne contient **aucune donnée d'élève**, seulement le programme.
4. Ouvrez une nouvelle session Claude Code en choisissant ce dépôt, puis donnez-moi la *Project URL* et la clé *anon public*. Je dépose tout et je règle `config.js`.

---

## Étape 3 · Publier la page (GitHub Pages)

1. Dans le dépôt, ouvrez **Settings**, puis **Pages**.
2. **Source** : *Deploy from a branch*. **Branch** : `main`, dossier `/ (root)`. Cliquez sur **Save**.
3. Après environ une minute, le lien de l'application s'affiche en haut de la page, par exemple `https://lycee-xxx.github.io/conventions/`.
4. Retournez dans Supabase, **Authentication** › **URL Configuration** :
   - collez ce lien dans **Site URL** ;
   - collez-le aussi dans **Redirect URLs**.
   Ce réglage sert aux e-mails de « mot de passe oublié » des adultes.

---

## Étape 4 · Premier démarrage

1. Ouvrez le lien de l'application.
2. Choisissez **Je suis un adulte**, puis **Créer mon compte**, avec l'adresse mise à l'étape 1 bis. Vous êtes administrateur.
3. Réglages › Établissement › **Lien de l’application** : remplacez l’ancien lien claude.ai par le nouveau lien. Il est rappelé dans les e-mails envoyés aux professeurs.
4. Réglages › **Sauvegarde / import** : importez l'export Pronote (avec la **date de naissance**), puis les entreprises.
5. Paramètres › **Équipe PFMP** : coordonnées et signatures des deux DDFPT et du secrétariat, puis fiches des professeurs principaux (avec leur date de naissance) et affectation des classes.
6. Paramètres › **Comptes & identifiants** › **Inviter l’équipe PFMP** : les deux DDFPT et le secrétariat reçoivent chacun une invitation à leur adresse e-mail. Envoyez-leur le lien : chacun choisit *Administration* › *Créer mon compte* avec cette adresse.
7. Élèves, professeurs, vie scolaire : **rien à créer**. Le compte se crée tout seul à la première connexion :
   - élève et professeur : onglet *Élève* ou *Professeur · Vie scolaire*, identifiant = nom en minuscules attaché + « . » + initiale du prénom (ex. `dupont.m`), mot de passe = date de naissance en chiffres (ex. `01022010`) ;
   - vie scolaire : identifiant `viescolaire`, mot de passe `viescolaire`.
   Les fiches à distribuer aux élèves s’impriment depuis *Comptes & identifiants* › *Fiches identifiants de la classe*.

**Date de naissance corrigée après une première connexion** : Comptes & identifiants › **Réinitialiser** sur la ligne de la personne. Ses démarches et son suivi sont conservés.

**Après 8 essais ratés**, l’identifiant est bloqué 15 minutes.

---

## Étape 5 · Installer l'application sur les téléphones, tablettes et ordinateurs

L'application s'installe comme une application classique, sans passer par un magasin d'applications : une icône **PFMP** sur l'écran d'accueil, ouverture en plein écran, connexion conservée.

- **iPhone, iPad** : ouvrir le lien dans **Safari** › bouton **Partager** › **Sur l'écran d'accueil** › **Ajouter**.
- **Android** : ouvrir le lien dans **Chrome** › bouton **📲 Installer l'application** en bas de l'écran (ou menu **⋮** › *Installer l'application*).
- **Ordinateur** (Chrome, Edge) : bouton **📲 Installer l'application**, ou icône d'installation à droite de la barre d'adresse.

Astuce : affichez un QR code du lien de l'application dans les salles et sur les fiches identifiants des élèves.

## Étape 6 (facultative) · Envoyer les e-mails directement dans la boîte Outlook des professeurs

Sans cette étape, le bouton **✉️ Prévenir** (onglet *Visites à confier*) ouvre un e-mail déjà rempli dans la messagerie du professeur principal, qui clique sur *Envoyer*. Avec cette étape, l'e-mail **part tout seul** dans la boîte professionnelle (Outlook) du professeur, en un clic, depuis l'ordinateur, la tablette ou le téléphone. Une réponse du professeur arrive directement au professeur principal.

L'envoi passe par **Brevo**, un service français d'envoi d'e-mails (offre gratuite : 300 e-mails par jour). Comptez 15 minutes.

1. **Compte Brevo** : créez un compte gratuit sur brevo.com avec l'adresse du secrétariat des stages.
2. **Adresse d'envoi** : dans Brevo, menu **Expéditeurs, domaines et IP dédiées › Expéditeurs › Ajouter un expéditeur**. Saisissez l'adresse qui enverra les e-mails (par exemple l'adresse des stages du lycée), puis cliquez sur le lien de validation reçu dans cette boîte.
   *Conseil* : demandez à votre informaticien d'**authentifier le domaine** du lycée dans Brevo (menu *Domaines*). Sinon, certains e-mails risquent d'arriver dans les courriers indésirables d'Outlook la première fois. Demandez alors aux professeurs d'ajouter l'adresse à leurs expéditeurs approuvés.
3. **Clé API** : dans Brevo, menu **SMTP et API › Clés API › Générer une nouvelle clé**. Copiez-la : elle ne s'affiche qu'une fois.
4. **Fonction d'envoi** : dans Supabase, menu **Edge Functions › Deploy a new function › Via Editor**. Nommez-la exactement `envoyer-mail`. Remplacez tout le code par le contenu du fichier `supabase/functions/envoyer-mail/index.ts`, puis **Deploy function**.
5. **Secrets** : dans Supabase, **Edge Functions › Secrets**, ajoutez :
   - `BREVO_API_KEY` : la clé copiée à l'étape 3 ;
   - `EXPEDITEUR_EMAIL` : l'adresse validée à l'étape 2 ;
   - `EXPEDITEUR_NOM` (facultatif) : le nom affiché, par exemple *Stages · Lycée Saint Joseph*.
6. **Activer** : sur GitHub, dans `config.js`, remplacez `envoiDirect: false` par `envoiDirect: true`, puis enregistrez (*Commit changes*).

Vérification : connectez-vous comme professeur principal, onglet *Visites à confier*. Le bandeau bleu indique « envoi direct dans leur boîte ». Un clic sur **✉️ Prévenir** affiche « E-mail envoyé à … ».

**Sécurité** : seuls les professeurs et l'administration connectés peuvent envoyer, et uniquement vers une adresse de professeur enregistrée dans *Paramètres › Équipe PFMP*. La clé Brevo reste dans Supabase : elle n'apparaît jamais dans la page.

## Comment l'entreprise signe, sans compte

1. L'élève enregistre son entreprise depuis son espace (recherche par nom ou SIRET, la fiche se remplit toute seule).
2. Il choisit :
   - **Signer maintenant sur cet appareil** : lui, le tuteur puis le responsable légal signent au doigt sur la même tablette ou le même téléphone ;
   - **Envoyer à l'entreprise** : l'entreprise reçoit par e-mail (ou SMS, WhatsApp…) un **lien sécurisé**, propre à cette convention et valable 60 jours. Elle vérifie ses informations, lit la convention et signe en ligne.
3. Le professeur principal, puis le DDFPT de la formation signent ; le secrétariat des stages fait le contrôle final et l'envoi tripartite.

Le lien de l'entreprise ne donne accès **qu'à sa convention**. Il ne permet d'écrire que sa fiche (tant que le lycée ne l'a pas enregistrée) et sa propre signature. Ces règles sont vérifiées par la base.

---

## Mettre à jour une installation existante

À chaque nouvelle version : dans Supabase, **SQL Editor**, collez de nouveau tout le contenu de `supabase.sql` puis **Run** (le script peut être relancé sans risque : il ne supprime aucune donnée). Puis remplacez `index.html` (et les autres fichiers modifiés) sur GitHub.

La version du 10 décembre 2026 ajoute les **fiches de frais de visite** : chaque professeur ne voit que les siennes et ne peut ni les signer à la place du DDFPT, ni les marquer transmises à la comptabilité. Pensez à renseigner l'e-mail du **service comptabilité** dans *Paramètres › Équipe PFMP*.

La version suivante ajoute l'**espace Comptabilité** et le **barème kilométrique** :
1. Relancez `supabase.sql` : il crée le rôle « Comptabilité » et ses règles. La comptabilité ne voit que les fiches que le DDFPT lui a transmises. Elle n'y modifie que l'acquittement et le versement.
2. Dans *Frais de déplacement › Modifier les réglages*, renseignez l'**indemnité kilométrique** (€ par km, véhicule personnel) et l'**e-mail du service comptabilité**.
3. Dans *Paramètres › Comptes*, invitez l'e-mail de la comptabilité avec le rôle **Comptabilité**. Le bouton qui invite l'équipe le fait aussi. La personne crée son compte par l'onglet « Administration · comptabilité ». Le lien direct se termine par `#compta`.

## À savoir

| | |
|---|---|
| **Qui voit quoi** | Administration : tout. Vie scolaire et professeurs : tout sauf les RIB, scans et pièces justificatives. Élève : uniquement ses propres données. Il ne peut pas valider lui-même ses démarches. Ces règles sont vérifiées **par la base**, pas seulement par la page. |
| **Limites gratuites** | 500 Mo de données (largement suffisant) et 1 Go de fichiers. Projet mis en pause après 7 jours **sans aucune connexion** : on le relance d'un clic dans Supabase (*Restore project*). |
| **Non disponible dans la version gratuite** | Lecture automatique des scans et des RIB par l'IA, et envoi par Gmail. Ces deux fonctions passent par Claude. Les envois se font par Outlook (fichiers .eml), et les scans se classent à la main. Exception : les e-mails aux professeurs pour les visites de PFMP partent directement si l'étape 6 est faite. |
| **Sauvegarde** | Réglages › Sauvegarde complète, une fois par mois et avant chaque gros import. |
| **RGPD** | Les données sont hébergées en Europe (Paris), mais chez un prestataire américain (Supabase). Faites valider par le DPO de l'établissement et inscrivez le traitement au registre. |
| **Mises à jour** | Je dépose la nouvelle version sur GitHub : le **même lien** affiche la nouvelle version environ une minute plus tard. Les données ne bougent pas. Quand une mise à jour ajoute des règles à la base (comme le lien sécurisé des entreprises), recollez **supabase.sql** dans Supabase › SQL Editor › Run : le script ne supprime aucune donnée. |
| **Fichiers à déposer** | `index.html`, `config.js`, `supabase.js`, `hebergement.js`, `sw.js`, `manifest.webmanifest` et les icônes `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable.png`. |
