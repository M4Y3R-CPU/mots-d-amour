# 💌 Mots d'amour

Une petite app pour lui envoyer **un mot d'amour par jour** en notification sur son téléphone.

- **Elle** a une app sur son écran d'accueil. Elle reçoit une notif chaque jour et garde tous tes mots.
- **Toi**, tu écris tes mots à l'avance dans ta page admin. Tu peux les programmer pour une date précise (anniversaire, Saint-Valentin…).
- **GitHub** envoie la notif automatiquement chaque jour, à l'heure que tu as choisie. C'est gratuit.

Tes messages sont **chiffrés** avec ton mot de passe secret. Le dépôt est public, mais personne ne peut les lire, même pas elle en avance 😉

---

## Installation (environ 15 minutes, une seule fois)

### 1. Créer le dépôt GitHub
1. Va sur https://github.com/new
2. Nom du dépôt : par exemple `mots-d-amour`. Coche **Public** (obligatoire pour l'hébergement gratuit).
3. Clique sur **Create repository**.
4. Mets tous les fichiers de ce dossier dedans : clique sur *uploading an existing file* et glisse tout le contenu du dossier, **sauf `node_modules`**.
   ⚠️ Le dossier `.github` est caché sur certains ordis : vérifie qu'il est bien envoyé. Sans lui, l'envoi automatique ne marche pas.

### 2. Mettre le site en ligne
1. Dans le dépôt : **Settings → Pages**
2. Source : *Deploy from a branch*. Branch : `main` et `/ (root)`, puis **Save**.
3. Après 1 ou 2 minutes, ton site est en ligne à l'adresse `https://TON-PSEUDO.github.io/mots-d-amour/`

### 3. Créer ton jeton GitHub (pour la page admin)
1. Ouvre https://github.com/settings/personal-access-tokens/new
2. Token name : `mots d'amour`. Expiration : la plus longue possible (tu pourras le renouveler).
3. Repository access : **Only select repositories**, puis choisis ton dépôt.
4. Permissions → Repository permissions :
   - **Contents** : Read and write
   - **Actions** : Read and write
5. **Generate token**, puis copie-le.

### 4. Ouvrir ta page admin
1. Va sur `https://TON-PSEUDO.github.io/mots-d-amour/admin.html` (garde ce lien pour toi !).
2. Colle ton jeton et choisis un **mot de passe secret**, une phrase longue que tu n'oublieras pas.
3. Clique sur **Initialiser l'app**.

### 5. Donner le mot de passe à GitHub
Pour qu'il puisse envoyer les mots tout seul :
1. Dans le dépôt : **Settings → Secrets and variables → Actions → New repository secret**
2. Name : `PASSPHRASE`. Secret : **exactement** le même mot de passe secret que dans la page admin.
3. **Add secret**.

### 6. Installer l'app sur son téléphone
1. Envoie-lui le lien `https://TON-PSEUDO.github.io/mots-d-amour/`. Il est aussi en bas de ta page admin.
2. Elle l'ouvre dans **Chrome** et appuie sur **Installer** (ou menu ⋮ → *Ajouter à l'écran d'accueil*).
3. Dans l'app, elle appuie sur **Activer**, autorise les notifications, puis **Envoyer le code** (par WhatsApp, SMS…).
4. Toi, tu colles ce code dans ta page admin, partie **Ses appareils**, puis **Ajouter l'appareil**.
5. Clique sur **Envoyer un test** : elle doit recevoir une notif dans la minute 🎉

---

## Au quotidien
- Écris tes mots dans la page admin. Ils partent dans l'ordre de la file, un par jour.
- Pour écrire plein de mots d'un coup, coche **Plusieurs mots d'un coup**, puis écris un mot par ligne.
- Tu peux réordonner, modifier ou supprimer un mot, et choisir l'heure d'envoi dans **Réglages**.
- **Les grandes fêtes** (son anniversaire le 3 juin, Saint-Valentin, Noël, Nouvel an, et celles que tu ajoutes) : écris un message spécial à l'avance. Ce jour-là, il remplace le mot du jour, qui attendra le lendemain. Ça revient chaque année. Ta page admin te prévient 2 semaines avant si tu n'as pas encore écrit le message.
- **Votre histoire** : indique la date où vous vous êtes mis ensemble. Chaque mois, ce jour-là (le 13 si c'était un 13), elle reçoit une notif en plus, du genre « Ça fait 1 an et 3 mois qu'on est ensemble ». Tu peux changer le texte : `{duree}` est remplacé par la durée.
- Si tu n'as plus de mots en attente, l'app lui renvoie un de tes anciens mots au hasard. Tu peux désactiver ça dans les réglages.
- Pour voir ce qui s'est passé : onglet **Actions** du dépôt, workflow « Mot du jour ».

## En cas de souci
| Problème | Solution |
|---|---|
| Elle ne reçoit rien | Regarde l'onglet **Actions** du dépôt : le message d'erreur y est écrit en français. |
| « PASSPHRASE n'est pas configuré » | Refais l'étape 5. |
| « Impossible de déchiffrer » | Le secret `PASSPHRASE` n'est pas identique au mot de passe de la page admin. |
| « Jeton invalide ou expiré » | Crée un nouveau jeton (étape 3), puis déconnecte-toi et reconnecte-toi dans la page admin. |
| Elle a changé de téléphone | Elle installe l'app sur le nouveau, puis t'envoie son nouveau code. |
| L'heure d'envoi n'est pas pile | C'est normal, GitHub peut avoir quelques minutes de retard. |

⚠️ **N'oublie pas ton mot de passe secret** : sans lui, impossible de relire tes mots en attente.
