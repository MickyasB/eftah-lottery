-- ኤፍታህ Lottery Platform Database Schema (PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(255) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL DEFAULT '',
  phone_number VARCHAR(50) DEFAULT '',
  role VARCHAR(20) NOT NULL DEFAULT 'user',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lotteries (
  id SERIAL PRIMARY KEY,
  created_by INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'cash_jackpot',
  ticket_price DECIMAL(12, 2) NOT NULL,
  total_tickets INT NOT NULL,
  draw_date TIMESTAMP NOT NULL,
  rewards TEXT NOT NULL DEFAULT '[]',
  winners TEXT NOT NULL DEFAULT '[]',
  status VARCHAR(30) NOT NULL DEFAULT 'open',
  drawn_at TIMESTAMP NULL DEFAULT NULL,
  image_url TEXT NULL DEFAULT NULL,
  media_urls TEXT DEFAULT '[]',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ticket_orders (
  id SERIAL PRIMARY KEY,
  lottery_id INT NOT NULL REFERENCES lotteries(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_numbers TEXT NOT NULL DEFAULT '[]',
  ticket_count INT NOT NULL,
  total_amount DECIMAL(12, 2) NOT NULL,
  payment_method VARCHAR(50) NOT NULL DEFAULT 'telebirr',
  reference_number VARCHAR(255) NOT NULL,
  proof_image TEXT NULL DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  admin_note TEXT NULL,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lottery_tickets (
  id SERIAL PRIMARY KEY,
  lottery_id INT NOT NULL REFERENCES lotteries(id) ON DELETE CASCADE,
  order_id INT NOT NULL REFERENCES ticket_orders(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_number INT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'pending_payment',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (lottery_id, ticket_number)
);

CREATE TABLE IF NOT EXISTS app_settings (
  id SERIAL PRIMARY KEY,
  cbe_account VARCHAR(100) DEFAULT '1000823098597',
  cbe_holder VARCHAR(255) DEFAULT 'ኪሮስ ሀይለስላሴ',
  telebirr_number VARCHAR(50) DEFAULT '0964242412',
  telebirr_holder VARCHAR(255) DEFAULT 'ኪሮስ ሀይለስላሴ'
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  user_id INT NULL,
  username VARCHAR(255) DEFAULT 'System',
  type VARCHAR(50) NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
