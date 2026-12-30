# SnowGames — du catalogue au tableau de bord

**Projet de fin d’études · Février à avril 2026 · Laravel, MySQL, React et Chart.js**

Comment mettre à jour un catalogue, contrôler les stocks lors d’une commande et suivre l’activité de la boutique ? Ces extraits du code Laravel de SnowGames montrent les trois étapes.

1. **[Import CSV](app/Console/Commands/SyncProductsFromCsv.php#L17)** — La commande vérifie les colonnes, retrouve les produits par identifiant et met à jour leurs prix et leurs stocks. Elle compte les lignes ignorées et les identifiants absents.
2. **[Transactions de stock](app/Services/CheckoutService.php#L97)** — Le service regroupe les quantités du panier par produit. Une transaction verrouille les lignes et [décrémente le stock](app/Services/CheckoutService.php#L73) si la quantité suffit. [L’annulation](app/Http/Controllers/Api/OrderController.php#L65) d’une commande en attente rétablit les quantités.
3. **[Requêtes du tableau de bord](app/Http/Controllers/Api/OrderController.php#L107)** — L’API compte les commandes par mois et calcule les montants hors annulations pour l’année en cours. Une jointure classe les huit produits les plus commandés en quantité sur tout l’historique.

Le catalogue de démonstration d’avril 2026 contient **58 références dans 19 catégories et 605 unités en stock**. Ce relevé décrit les stocks à la date de l’export. Il ne permet pas de calculer les ventes.

## Périmètre

La commande d’import est complète. Le service et le contrôleur sont limités aux méthodes utiles à cette présentation. Leur exécution nécessite l’application Laravel, ses modèles et une base MySQL. Les données brutes et la configuration de la boutique restent hors du dépôt.
