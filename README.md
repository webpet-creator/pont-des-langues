# ЯМ — Языковой мост · Le Pont des langues

Site de la communauté d’échange linguistique de Louis Kantala Sansi (Kalouga).

**Fonctions** : connexion Yandex ID et code par e-mail · profils (langues parlées et apprises, pays) · recherche de tandems parmi les vrais membres · rencontres avec inscription et places limitées · chat en temps réel (général, salons par langue, messages privés) · globe 3D des pays des membres · statistiques en direct · galerie photos · espace admin pour Louis · 3 langues (RU, FR, EN) · politique de confidentialité et consentement (152-ФЗ).

**Technique** : Node.js + Express, PostgreSQL, HTML/CSS/JS sans framework, Three.js (globe). Aucune dépendance étrangère à l’exécution : polices, Three.js et données servis par le site lui-même, données stockées en Russie.

---

## Mise en ligne (à faire une seule fois)

### 1. Avant de commencer

- Un **nom de domaine** acheté chez Timeweb.
- Un **serveur Timeweb Cloud** : Ubuntu 24.04, région Moscou, le plus petit tarif suffit.
- Dans la gestion DNS du domaine, un enregistrement **A** qui pointe vers l’adresse IP du serveur.

### 2. L’application Yandex ID (connexion « Войти с Яндекс ID »)

1. Va sur https://oauth.yandex.ru → « Создать приложение » → type **Веб-сервисы**.
2. Accès demandés : **Доступ к адресу электронной почты**, **Доступ к логину, имени и фамилии, полу**, **Доступ к портрету пользователя**.
3. **Redirect URI** : `https://TON-DOMAINE/auth/yandex/callback`
4. Note le **ClientID** et le **Client secret**.

### 3. La boîte mail qui envoie les codes de connexion

1. Crée une boîte Yandex (ex. `yamost@yandex.ru`).
2. Dans Yandex Почта → Настройки → Почтовые программы : coche « С сервера imap.yandex.ru по протоколу IMAP » (cela active aussi l’envoi SMTP).
3. Sur https://id.yandex.ru/security/app-passwords crée un **mot de passe d’application** de type « Почта ». C’est lui qu’on donne au script, pas le mot de passe normal.

### 4. Installer le site sur le serveur

Connecte-toi au serveur (console Timeweb ou `ssh root@IP`), puis :

```bash
apt-get update && apt-get install -y git
git clone https://github.com/webpet-creator/pont-des-langues.git
cd pont-des-langues
bash setup.sh
```

Le script pose les questions (domaine, e-mail de Louis, Yandex, boîte mail), installe tout et active le HTTPS.

### Mettre à jour le site plus tard

```bash
cd pont-des-langues && git pull && bash setup.sh
```

La configuration et les données sont conservées.

---

## Utilisation par Louis (administrateur)

L’e-mail indiqué comme admin donne accès à l’onglet **Админ** après connexion :
- **Встречи** : créer, modifier, supprimer une rencontre, voir les inscrits.
- **Участники** : liste des membres, bloquer un compte.
- **Фото** : ajouter les photos des rencontres (elles apparaissent sur l’accueil).
- Dans le chat, l’admin peut supprimer n’importe quel message.

## Lancer en local (développement)

```bash
npm install
cp .env.example .env   # puis adapter DATABASE_URL, BASE_URL=http://localhost:3000, DEV_LOGIN=true
node --env-file=.env server.js
```

Avec `DEV_LOGIN=true` et sans SMTP, le code de connexion s’affiche dans la console.

## Points juridiques (non exhaustif, ce n’est pas un avis juridique)

- **152-ФЗ** : données stockées sur un serveur en Russie, consentement séparé, suppression du compte par l’utilisateur. Avant un vrai lancement public, l’opérateur doit déposer une notification auprès de Roskomnadzor.
- **406-ФЗ** : pas de connexion Google ou Apple. Connexion par Yandex ID ou par e-mail d’un service russe uniquement (liste modifiable via `ALLOWED_EMAIL_DOMAINS`).
