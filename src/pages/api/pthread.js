
export default function handler(req, res) {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const { file } = req.query;

    const codes = {
        chatd: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <pthread.h>

int sock;

void *receive_msg(void *arg) {
    char buffer[1024];
    int n;

    while ((n = recv(sock, buffer, sizeof(buffer) - 1, 0)) > 0) {
        buffer[n] = '\\0';
        printf("\\nClient: %s", buffer);
    }

    printf("\\nClient déconnecté.\\n");
    exit(0);
    return NULL;
}

int main(int argc, char *argv[]) {
    if (argc != 2) {
        printf("Usage: ./chatd <port>\\n");
        return 1;
    }

    int server_fd, port = atoi(argv[1]);
    struct sockaddr_in server_addr, client_addr;
    socklen_t addr_len = sizeof(client_addr);

    server_fd = socket(AF_INET, SOCK_STREAM, 0);

    server_addr.sin_family = AF_INET;
    server_addr.sin_addr.s_addr = INADDR_ANY;
    server_addr.sin_port = htons(port);

    if (bind(server_fd, (struct sockaddr *)&server_addr, sizeof(server_addr)) < 0) {
        perror("bind");
        return 1;
    }

    if (listen(server_fd, 1) < 0) {
        perror("listen");
        return 1;
    }

    printf("En attente d'une connexion...\\n");

    sock = accept(server_fd, (struct sockaddr *)&client_addr, &addr_len);

    if (sock < 0) {
        perror("accept");
        return 1;
    }

    pthread_t thread;
    pthread_create(&thread, NULL, receive_msg, NULL);

    char buffer[1024];

    while (fgets(buffer, sizeof(buffer), stdin) != NULL) {
        if (send(sock, buffer, strlen(buffer), 0) <= 0)
            break;
    }

    close(sock);
    close(server_fd);
    return 0;
}`,

        chat: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <pthread.h>

int sock;

void *receive_msg(void *arg) {
    char buffer[1024];
    int n;

    while ((n = recv(sock, buffer, sizeof(buffer) - 1, 0)) > 0) {
        buffer[n] = '\\0';
        printf("\\nServeur: %s", buffer);
    }

    printf("\\nServeur déconnecté.\\n");
    exit(0);
    return NULL;
}

int main(int argc, char *argv[]) {
    if (argc != 3) {
        printf("Usage: ./chat <ip> <port>\\n");
        return 1;
    }

    struct sockaddr_in server_addr;
    int port = atoi(argv[2]);

    sock = socket(AF_INET, SOCK_STREAM, 0);

    server_addr.sin_family = AF_INET;
    server_addr.sin_port = htons(port);

    if (inet_pton(AF_INET, argv[1], &server_addr.sin_addr) <= 0) {
        printf("Adresse IP invalide.\\n");
        return 1;
    }

    if (connect(sock, (struct sockaddr *)&server_addr, sizeof(server_addr)) < 0) {
        perror("connect");
        return 1;
    }

    printf("Connecté au serveur !\\n");

    pthread_t thread;
    pthread_create(&thread, NULL, receive_msg, NULL);

    char buffer[1024];

    while (fgets(buffer, sizeof(buffer), stdin) != NULL) {
        if (send(sock, buffer, strlen(buffer), 0) <= 0)
            break;
    }

    close(sock);
    return 0;
}`
    };

    if (!codes[file]) {
        return res.status(400).json({ error: 'Fichier invalide. Utilisez chat ou chatd.' });
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${file}.c"`);

    return res.status(200).send(codes[file]);
}
