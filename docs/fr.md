# Homevolt

Lit votre batterie domestique **Homevolt** (Tibber, fabriquée par Polarium) sur le réseau local, par son
API locale : niveau de batterie, puissance de charge et de décharge, énergie chargée et déchargée, et les
mesures réseau, solaire et maison de ses pinces de courant. Lecture seule : l’intégration ne change jamais
un réglage de la batterie.

> **Développée sans le matériel : vos retours sont bienvenus.** L’intégration suit la documentation de
> l’API locale de Tibber et l’intégration Home Assistant, et elle est testée contre un Homevolt simulé.
> Dites-nous sur le forum Gladys ce que montre votre installation.

## Ce qu’elle fait

- Un appareil Gladys par installation Homevolt (une pile de plusieurs unités compte pour une seule).
- Niveau de batterie, énergie disponible, puissance de charge et de décharge, énergie chargée et
  déchargée (compteurs depuis la mise en service), température du système, état (en charge, en décharge,
  en veille, alarme).
- Avec les pinces de courant du Homevolt : puissance réseau (import +, export −), énergie importée du
  réseau et exportée vers lui, puissance et énergie solaires, consommation de la maison.
- Un widget de tableau de bord et deux déclencheurs de scène : la batterie atteint un niveau, ou passe
  sous un niveau.

## Prérequis

- Une batterie Homevolt sur le même réseau que Gladys, avec une adresse IP fixe (à régler dans votre box).
- Son **API locale activée** (voir ci-dessous).

### Activer l’API locale

Le serveur web local du Homevolt est **désactivé par défaut**. C’est Tibber qui l’active : contactez le
**service client Tibber** et demandez l’activation de l’API locale de votre Homevolt. Une fois activée,
elle répond à `http://<IP du Homevolt>/ems.json`.

Si un mot de passe a été défini sur ce serveur web (utilisateur `admin`), indiquez-le dans la
configuration. Sans mot de passe, laissez le champ vide.

## Configuration

| Champ                              | Défaut        | Rôle                                                                                                     |
| ---------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------- |
| Langue des noms de fonctionnalités | Français      | Noms donnés aux fonctionnalités à l’ajout de l’appareil (Gladys les garde ensuite).                      |
| Adresse du Homevolt                | (obligatoire) | Son adresse IP, par ex. `192.0.2.10`. Les noms `homevolt-….local` ne se résolvent pas dans le conteneur. |
| Mot de passe du serveur web local  | (vide)        | Seulement s’il a été défini sur le Homevolt (utilisateur `admin`).                                       |
| Intervalle de rafraîchissement     | 15 secondes   | 10 s, 15 s, 30 s ou 1 min. Seules les valeurs qui changent sont envoyées à Gladys.                       |

Enregistrez, puis ouvrez l’onglet **Découverte** et ajoutez le Homevolt. Si vous installez les pinces de
courant plus tard, cliquez sur **Mettre à jour** dans l’onglet Découverte pour obtenir leurs
fonctionnalités.

## Appareil

| Fonctionnalité                                       | Unité  | Remarques                                                               |
| ---------------------------------------------------- | ------ | ----------------------------------------------------------------------- |
| Niveau de batterie                                   | %      | Moyenne de la pile.                                                     |
| Énergie disponible                                   | kWh    | Ce que la batterie peut encore fournir.                                 |
| Puissance de charge / de décharge                    | W      | L’une des deux vaut 0.                                                  |
| Énergie chargée / déchargée                          | kWh    | Compteurs de la batterie depuis sa mise en service.                     |
| Température du système                               | °C     | L’unité la plus chaude.                                                 |
| État                                                 | texte  | En charge, en décharge, en veille, ou alarme avec les mots du firmware. |
| Puissance réseau (import +, export −)                | W      | Avec la pince réseau seulement.                                         |
| Énergie importée du réseau / exportée vers le réseau | kWh    | Avec la pince réseau seulement.                                         |
| Puissance solaire, énergie solaire produite          | W, kWh | Avec la pince solaire seulement.                                        |
| Consommation de la maison                            | W      | Calculée par le Homevolt à partir de ses pinces.                        |

## Suivi de l’énergie

Les compteurs de la batterie sont publiés comme index de charge et de décharge de batterie, ceux du réseau
comme index d’import et d’export réseau, et celui du solaire comme index de production. Aucun n’est un
index de consommation de la maison : rien n’est compté deux fois dans les vues énergie de Gladys.

## Actions

**Tester la connexion** (Intégrations → Homevolt → Configuration) : lit une fois le Homevolt et indique ce
qui répond : nombre d’unités, niveau de batterie, pinces de courant trouvées. Un échec s’affiche en rouge
avec sa cause (pas de réponse, mauvais mot de passe, API locale désactivée).

## Widget de tableau de bord

**Batterie Homevolt** : le niveau de batterie en jauge, l’énergie disponible, les puissances réseau,
solaire et maison quand les pinces sont là, et une liste d’état (ce que fait la batterie, sa température,
la connexion). Les tuiles suivent les valeurs en direct. Deux réglages masquent les tuiles
réseau/solaire/maison ou la liste d’état.

## Déclencheurs de scène

- **La batterie Homevolt atteint un niveau** (80, 90, 95 ou 100 %) : une fois par charge ; il ne se
  redéclenche qu’après une baisse de 3 points. 100 % compte à partir de 99,5 %.
- **La batterie Homevolt passe sous un niveau** (5 à 50 %) : une fois par décharge ; il ne se redéclenche
  qu’après une remontée de 3 points au-dessus du seuil.

Rien ne se déclenche à la première lecture après un redémarrage. Variables : nom de l’appareil, niveau
franchi, niveau de batterie.

## Exemples de scènes

- La batterie est pleine : lancer le chauffe-eau ou le lave-vaisselle sur le surplus solaire.
- La batterie passe sous 20 % : envoyer un message, ou couper une charge non essentielle.

## Rafraîchissement et règles de l’API

Une requête (`GET /ems.json`) par rafraîchissement, sur le réseau local seulement ; rien ne passe par le
cloud Tibber. L’intégration lit le Homevolt sur son propre minuteur à l’intervalle choisi, et
l’interrogation par Gladys reste en secours. Une valeur stable est renvoyée toutes les 6 heures pour ne
jamais paraître périmée.

## Dépannage

- **« ne répond pas »** : vérifiez l’adresse IP, et que Gladys atteint le réseau de la batterie.
- **« refuse le mot de passe »** : vérifiez le mot de passe du serveur web local (utilisateur `admin`).
  Après un mot de passe refusé, l’intégration arrête de lire le Homevolt (il ralentit après de mauvais mots de passe) jusqu’à ce que vous enregistriez de nouveau la configuration.
- **« répond, mais pas son API locale »** : l’API locale n’est pas activée : demandez-le au service client
  Tibber.
- Lancez **Tester la connexion**, puis réglez `LOG_LEVEL=debug` pour le détail.

## Limites

- Lecture seule : pas de pilotage de la batterie (mode, planning, limites de puissance), volontairement.
- Les valeurs réseau, solaire et maison demandent les pinces de courant du Homevolt.
- Le sens de certains compteurs vient de la documentation et n’a pas été vérifié sur une vraie
  installation : signalez ce qui vous paraît faux.

Cette intégration n’est pas affiliée à Homevolt, Tibber ni Polarium.
