# Secret

Ton budget du mois, rien qu’à toi. Une appli à installer sur l’écran d’accueil de l’iPhone.

- **Un mois commence le jour de la paie** : tu indiques ce que tu as reçu et tu le répartis dans tes catégories.
- **Plusieurs revenus** : salaire, prime d’activité, APL (CAF) ou n’importe quelle autre source, à ajouter aussi en cours de mois.
- **À chaque dépense**, le reste de la catégorie et le reste du mois se mettent à jour, avec des barres de progression.
- **Avant de dépasser** une catégorie, l’appli te prévient et te propose de prendre l’argent ailleurs.
- **Tu peux déplacer de l’argent** d’une catégorie à une autre en cours de mois (les 20 € qui restent sur le train vont dans les courses).
- **Des catégories ponctuelles** pour un mois seulement (« Anniversaire maman »).
- **Une description sur chaque catégorie**, en italique, pour noter ce que tu veux ; elle suit la catégorie d’un mois à l’autre.
- **L’ordre des catégories se change en les glissant** : pour le mois en cours avec « Ordre » sur l’accueil, pour les prochains mois dans Plus → Catégories de base.
- Dépenses récurrentes ajoutées automatiquement, raccourcis en un tap, remboursements à suivre.
- **Un onglet Graphiques** : la répartition par catégorie, le rythme des dépenses jour après jour (comparé au mois d’avant) et l’évolution mois par mois, au total ou pour une seule catégorie.
- **Une liste à faire dans chaque catégorie**, facultative : quand on coche une ligne, l’appli demande combien on a dépensé et l’ajoute aux dépenses de la catégorie.
- Historique des mois passés, export Excel et sauvegarde.
- **Connexion avec ton nom et un code à 4–6 chiffres**, sans email. Face ID se lance tout seul quand tu n’as pas utilisé l’appli depuis 30 minutes (délai réglable) ; sinon, tu tapes ton code.
- Plusieurs comptes possibles sur la même appli : chacun ne voit que ses données.

Les données sont dans **ta propre base Supabase** et l’appli est hébergée sur **ton propre Vercel**. Personne d’autre n’y a accès.

---

## Installation (20 minutes, une seule fois)

Il te faut trois comptes gratuits : [GitHub](https://github.com/signup), [Supabase](https://supabase.com) et [Vercel](https://vercel.com/signup). Le plus simple est de créer d’abord GitHub, puis de te connecter à Supabase et à Vercel avec « Continue with GitHub ».

### 1. Créer la base de données (Supabase)

1. Sur [supabase.com/dashboard](https://supabase.com/dashboard), clique sur **New project**.
   - Name : `secret`
   - Database password : clique sur **Generate a password** (tu n’en auras pas besoin ensuite)
   - Region : **West EU (Paris)**
   - Clique sur **Create new project** et attends une minute.
2. Dans le menu de gauche, ouvre **SQL Editor**, puis **New query**.
3. Ouvre le fichier [`supabase/schema.sql`](supabase/schema.sql) de ce dépôt, copie tout son contenu, colle-le dans l’éditeur et clique sur **Run**. Tu dois voir « Success. No rows returned ».

### 2. Autoriser la connexion par nom et code

L’appli n’utilise pas d’email : chaque téléphone reçoit une session anonyme, reliée à ton compte quand tu tapes ton nom et ton code.

1. Menu de gauche : **Authentication** › **Sign In / Providers**.
2. Active **Allow anonymous sign-ins** et enregistre. Laisse **Allow new users to sign up** activé.

Ton compte (nom + code), tu le crées ensuite directement dans l’appli.

### 3. Récupérer les deux clés

Dans **Project Settings** (la roue dentée) :

- **Data API** : copie la **Project URL** (elle ressemble à `https://abcdefgh.supabase.co`).
- **API Keys** : copie la **Publishable key** (elle commence par `sb_publishable_`).

Garde-les dans une note, tu les colles à l’étape suivante.

### 4. Mettre l’appli en ligne (Vercel)

Clique sur ce bouton :

[![Déployer sur Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fabderrzakseghir%2FBudgetManager&project-name=secret&repository-name=secret&env=VITE_SUPABASE_URL,VITE_SUPABASE_PUBLISHABLE_KEY&envDescription=La%20Project%20URL%20et%20la%20Publishable%20key%20de%20ton%20projet%20Supabase&envLink=https%3A%2F%2Fsupabase.com%2Fdashboard%2Fproject%2F_%2Fsettings%2Fapi-keys)

1. Vercel te propose de créer un dépôt : choisis **ton** compte GitHub, garde le nom `secret`, coche **Private**.
2. Vercel demande deux variables :
   - `VITE_SUPABASE_URL` : la Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` : la Publishable key
3. Clique sur **Deploy**. Au bout d’une minute, Vercel affiche l’adresse de ton appli (par exemple `secret-xxxx.vercel.app`).

Le code est copié dans un nouveau dépôt sur **ton** GitHub. Ce n’est pas un fork : ta copie ne dépend pas du dépôt d’origine, même s’il devient privé ou disparaît.

### 5. L’installer sur l’iPhone

1. Ouvre l’adresse de ton appli dans **Safari**.
2. Touche le bouton **Partager**, puis **Sur l’écran d’accueil**, puis **Ajouter**.
3. Ouvre **Secret** depuis son icône et touche **Créer mon compte** : ton nom, puis ton code (4 à 6 chiffres).
4. L’appli t’affiche ton **code de secours** : fais une capture d’écran ou garde-le dans Notes.
5. Accepte **Face ID** : il se lancera tout seul, 30 minutes après ta dernière utilisation. Le délai se change dans Plus › Sécurité (de « À chaque ouverture » à « Jamais »).

C’est prêt : l’appli te demande tes catégories de base, puis ta première paie.

**Fermer la création de comptes** (conseillé, une fois vos comptes créés) : dans le SQL Editor de Supabase, lance

```sql
update app_settings set accounts_open = false;
```

(`true` pour la rouvrir.)

---

## Bon à savoir

- **Mise en pause de Supabase** : un projet gratuit est mis en pause après 7 jours sans activité. Vercel appelle la base une fois par jour (voir `vercel.json` et `api/keepalive.js`) pour éviter ça. S’il est quand même en pause, ouvre ton projet sur supabase.com et clique sur **Restore**. Les données ne sont pas perdues.
- **Sauvegarde** : onglet Plus › Sauvegarde complète, à enregistrer dans Fichiers de temps en temps.
- **Sécurité** : ton code n’est jamais stocké en clair, et 5 codes faux de suite bloquent le compte 15 minutes. Un appareil ne voit tes données qu’une fois relié à ton compte avec ton nom et ton code. Face ID ou le code verrouillent ensuite l’écran, 30 minutes après la dernière utilisation (réglable dans Plus › Sécurité).
- **Code oublié**, trois solutions, toutes gratuites :
  1. **Sur ton iPhone déjà connecté** : déverrouille avec Face ID, puis Plus › **Changer mon code**. L’ancien n’est pas demandé.
  2. **Avec ton code de secours** (affiché à la création du compte) : sur l’écran de code, **Code oublié ?** › **J’ai mon code de secours**. Marche depuis n’importe quel appareil. Tu peux en générer un nouveau dans Plus › Code de secours.
  3. **En dernier recours**, depuis le SQL Editor de Supabase : `select admin_reset_pin('Ton nom', '1234');`

---

## Pour le développement

```bash
npm install
cp .env.example .env.local   # remplir avec l'URL et la clé Supabase
npm run dev                  # http://localhost:5173
npm run build                # vérification TypeScript + build de production
npm run icons                # régénère les icônes depuis assets/icon.svg
```

Stack : React 19, Vite, TypeScript, Zustand, Supabase (Postgres + Auth, sécurité par ligne), PWA (vite-plugin-pwa).

```
api/keepalive.js        appel quotidien pour garder Supabase actif
supabase/schema.sql     comptes (nom + code), tables, règles de sécurité, fonctions
src/lib/                données (store Supabase), calculs, formats, Face ID, export
src/screens/            Accueil, Historique, Graphiques, Plus, connexion, premier lancement
src/sheets/             panneaux : dépense, catégorie, nouveau mois, revenus, réglages
src/components/         barre de progression, graphique, champs, onglets
```

Les montants sont stockés en euros (`numeric`) en base et manipulés en centimes (entiers) dans l’appli.

### Mettre à jour l’appli d’une autre personne

Son dépôt est indépendant. Pour lui envoyer une nouvelle version, elle peut t’ajouter comme collaborateur sur son dépôt (Settings › Collaborators) : tu y pousses les changements et Vercel redéploie tout seul. Si le schéma de la base change, il faut aussi relancer `supabase/schema.sql` dans son Supabase : le script peut être relancé sans risque et convertit les anciennes données (par exemple la paie unique de la v1 devient une source de revenu « Salaire »).

### Version de test

`npm run demo` construit `dist-demo/secret-demo.html` : toute l’appli dans une seule page, sans Supabase, les données restant dans le navigateur. Pratique pour faire tester sans rien installer.
