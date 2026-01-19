-- Добавляем столбцы в таблицу Customer (SQLite)
-- Роль пользователя: CUSTOMER / MANAGER / ADMIN
ALTER TABLE Customer ADD COLUMN role TEXT NOT NULL DEFAULT 'CUSTOMER';
-- Персональная скидка на аккаунт, в процентах (0..100)
ALTER TABLE Customer ADD COLUMN discountPercent INTEGER NOT NULL DEFAULT 0;