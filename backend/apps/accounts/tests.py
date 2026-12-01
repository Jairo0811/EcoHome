from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()


class AccountApiTests(APITestCase):
    def setUp(self):
        cache.clear()  # Aísla el throttling de autenticación entre pruebas.

    def obtain(self, username="eco", password="StrongPass123!"):
        return self.client.post("/api/v1/auth/token/", {"username": username, "password": password}, format="json")

    def test_register_login_and_me(self):
        register = self.client.post(
            "/api/v1/auth/register/",
            {"username": "eco", "email": "eco@example.com", "password": "StrongPass123!"},
            format="json",
        )
        self.assertEqual(register.status_code, status.HTTP_201_CREATED)
        token = self.obtain()
        self.assertEqual(token.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.data['access']}")
        me = self.client.get("/api/v1/auth/me/")
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(me.data["username"], "eco")

    def test_register_rejects_weak_or_duplicate_credentials(self):
        weak = self.client.post("/api/v1/auth/register/", {"username": "eco", "email": "e@x.com", "password": "12345678"}, format="json")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.data)
        User.objects.create_user("Eco", password="StrongPass123!")
        dup = self.client.post("/api/v1/auth/register/", {"username": "eco", "email": "e@x.com", "password": "StrongPass123!"}, format="json")
        self.assertEqual(dup.status_code, 400)
        self.assertIn("username", dup.data)

    def test_refresh_is_reusable_until_logout(self):
        """Renovaciones concurrentes (pestañas, recargas) no invalidan la sesión."""
        User.objects.create_user("eco", password="StrongPass123!")
        tokens = self.obtain().data
        for _ in range(2):
            renewed = self.client.post("/api/v1/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
            self.assertEqual(renewed.status_code, 200)
            self.assertIn("access", renewed.data)
            self.assertNotIn("refresh", renewed.data)
        self.client.post("/api/v1/auth/logout/", {"refresh": tokens["refresh"]}, format="json")
        revoked = self.client.post("/api/v1/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(revoked.status_code, 401)

    def test_logout_revokes_refresh_token(self):
        User.objects.create_user("eco", password="StrongPass123!")
        tokens = self.obtain().data
        self.assertEqual(self.client.post("/api/v1/auth/logout/", {"refresh": tokens["refresh"]}, format="json").status_code, 205)
        self.assertEqual(self.client.post("/api/v1/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code, 401)

    def test_logout_is_idempotent_and_tolerates_garbage(self):
        for body in ({}, {"refresh": "basura"}, {"refresh": 123}):
            with self.subTest(body=body):
                self.assertEqual(self.client.post("/api/v1/auth/logout/", body, format="json").status_code, 205)

    def test_invalid_access_token_is_rejected(self):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer no-es-un-jwt")
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 401)
        self.assertEqual(self.client.get("/api/v1/homes/").status_code, 401)
