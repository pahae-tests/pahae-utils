
export default function handler(req, res) {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const { file } = req.query;

    const codes = {
        chatssld: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <pthread.h>
#include <openssl/ssl.h>
#include <openssl/err.h>

SSL *ssl;

void *receive_msg(void *arg) {
    char buffer[1024];
    int n;

    while ((n = SSL_read(ssl, buffer, sizeof(buffer) - 1)) > 0) {
        buffer[n] = '\\0';
        printf("\\nClient: %s", buffer);
    }

    printf("\\nClient déconnecté.\\n");
    exit(0);
    return NULL;
}

int main(int argc, char *argv[]) {
    if (argc != 2) {
        printf("Usage: ./chatssld <port>\\n");
        return 1;
    }

    int server_fd, port = atoi(argv[1]);
    struct sockaddr_in server_addr, client_addr;
    socklen_t addr_len = sizeof(client_addr);

    SSL_CTX *ctx = SSL_CTX_new(TLS_server_method());

    if (!ctx) {
        ERR_print_errors_fp(stderr);
        return 1;
    }

    SSL_CTX_set_min_proto_version(ctx, TLS1_2_VERSION);

    if (SSL_CTX_use_certificate_file(ctx, "cert.pem", SSL_FILETYPE_PEM) <= 0 ||
        SSL_CTX_use_PrivateKey_file(ctx, "server.key", SSL_FILETYPE_PEM) <= 0) {
        ERR_print_errors_fp(stderr);
        return 1;
    }

    if (!SSL_CTX_check_private_key(ctx)) {
        ERR_print_errors_fp(stderr);
        return 1;
    }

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

    printf("En attente d'une connexion sécurisée...\\n");

    int client_fd = accept(server_fd, (struct sockaddr *)&client_addr, &addr_len);

    if (client_fd < 0) {
        perror("accept");
        return 1;
    }

    ssl = SSL_new(ctx);
    SSL_set_fd(ssl, client_fd);

    if (SSL_accept(ssl) <= 0) {
        ERR_print_errors_fp(stderr);
        return 1;
    }

    printf("Connexion TLS établie avec %s\\n", inet_ntoa(client_addr.sin_addr));

    pthread_t thread;
    pthread_create(&thread, NULL, receive_msg, NULL);

    char buffer[1024];

    while (fgets(buffer, sizeof(buffer), stdin) != NULL) {
        if (SSL_write(ssl, buffer, strlen(buffer)) <= 0)
            break;
    }

    SSL_shutdown(ssl);
    SSL_free(ssl);
    SSL_CTX_free(ctx);
    close(client_fd);
    close(server_fd);

    return 0;
}`,

        chatssl: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <pthread.h>
#include <openssl/ssl.h>
#include <openssl/err.h>
#include <openssl/x509_vfy.h>

SSL *ssl;

void *receive_msg(void *arg) {
    char buffer[1024];
    int n;

    while ((n = SSL_read(ssl, buffer, sizeof(buffer) - 1)) > 0) {
        buffer[n] = '\\0';
        printf("\\nServeur: %s", buffer);
    }

    printf("\\nServeur déconnecté.\\n");
    exit(0);
    return NULL;
}

int main(int argc, char *argv[]) {
    if (argc != 3) {
        printf("Usage: ./chatssl <ip> <port>\\n");
        return 1;
    }

    struct sockaddr_in server_addr;
    int port = atoi(argv[2]);

    SSL_CTX *ctx = SSL_CTX_new(TLS_client_method());

    if (!ctx) {
        ERR_print_errors_fp(stderr);
        return 1;
    }

    SSL_CTX_set_min_proto_version(ctx, TLS1_2_VERSION);
    SSL_CTX_set_verify(ctx, SSL_VERIFY_PEER, NULL);

    if (!SSL_CTX_load_verify_locations(ctx, "cert.pem", NULL)) {
        ERR_print_errors_fp(stderr);
        return 1;
    }

    int sock = socket(AF_INET, SOCK_STREAM, 0);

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

    ssl = SSL_new(ctx);
    SSL_set_fd(ssl, sock);

    X509_VERIFY_PARAM_set1_ip_asc(SSL_get0_param(ssl), argv[1]);

    if (SSL_connect(ssl) <= 0) {
        ERR_print_errors_fp(stderr);
        return 1;
    }

    if (SSL_get_verify_result(ssl) != X509_V_OK) {
        printf("Certificat du serveur invalide.\\n");
        return 1;
    }

    printf("Connexion TLS sécurisée établie !\\n");

    pthread_t thread;
    pthread_create(&thread, NULL, receive_msg, NULL);

    char buffer[1024];

    while (fgets(buffer, sizeof(buffer), stdin) != NULL) {
        if (SSL_write(ssl, buffer, strlen(buffer)) <= 0)
            break;
    }

    SSL_shutdown(ssl);
    SSL_free(ssl);
    SSL_CTX_free(ctx);
    close(sock);

    return 0;
}`
    };

    if (!codes[file]) {
        return res.status(400).json({
            error: 'Fichier invalide. Utilisez chatssld ou chatssl.'
        });
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader(
        'Content-Disposition',
        `attachment; filename="${file}.c"`
    );

    return res.status(200).send(codes[file]);
}
