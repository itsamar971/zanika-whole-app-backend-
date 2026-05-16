-- Seed Data for Zanika

-- 1. Waste Categories
INSERT INTO public.waste_categories (id, display_name, description, co2_factor_kg, accepted_items, rejected_items)
VALUES 
('PAPER', 'Paper & Cardboard', 'Clean paper, newspapers, magazines, and cardboard boxes.', 1.1, ARRAY['Newspapers', 'Cardboard', 'Office Paper', 'Books'], ARRAY['Dirty Paper', 'Tissues', 'Waxed Paper']),
('PLASTIC', 'Plastic Bottles & Containers', 'PET bottles, milk jugs, and clean plastic containers.', 1.5, ARRAY['Water Bottles', 'Detergent Bottles', 'Food Tubs'], ARRAY['Oil Bottles', 'Plastic Wrappings', 'Polystyrene']),
('METAL', 'Metal Cans', 'Aluminium beverage cans and steel food tins.', 1.8, ARRAY['Soda Cans', 'Food Tins', 'Aerosol Cans'], ARRAY['Propane Tanks', 'Paint Cans', 'Sharp Metal']),
('GLASS', 'Glass Bottles', 'Glass jars and bottles of any color.', 0.3, ARRAY['Wine Bottles', 'Beer Bottles', 'Food Jars'], ARRAY['Pyrex', 'Mirrors', 'Light Bulbs', 'Window Glass']),
('EWASTE', 'Electronic Waste', 'Small appliances, batteries, and old electronics.', 2.0, ARRAY['Keyboards', 'Cables', 'Chargers', 'Old Phones'], ARRAY['Refrigerators', 'Washing Machines', 'CFL Bulbs']),
('OTHER', 'Other Recyclables', 'Miscellaneous items like textiles and rubber.', 0.5, ARRAY['Old Clothes', 'Rubber Mats'], ARRAY['Medical Waste', 'Diapers', 'Hazardous Waste']);

-- 2. Sample Zones
INSERT INTO public.zones (name, city, is_active)
VALUES 
('HSR Layout', 'Bangalore', true),
('Indiranagar', 'Bangalore', true),
('Koramangala', 'Bangalore', true),
('Whitefield', 'Bangalore', true);
