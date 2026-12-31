-- Chile counts as one region: its valleys lie close together, and sources hardly
-- ever judge their vintages separately.
UPDATE wines SET region = 'Chile' WHERE region IN ('Colchagua', 'Cachapoal');
