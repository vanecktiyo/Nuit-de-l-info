// Préchargé dans les tests http-server : agent HTTP global sans keep-alive (Node >= 19 l'active par
// défaut). Sinon une connexion d'un sous-test peut resservir au suivant, qui écoute sur le même port,
// et atteindre l'ancien serveur, configuré autrement.
const http = require('http');
http.globalAgent = new http.Agent({ keepAlive: false });
