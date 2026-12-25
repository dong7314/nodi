-- Preset positions can grow beyond smallint as users append new presets.
ALTER TABLE starter_presets ALTER COLUMN order_index TYPE bigint;
