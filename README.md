# MIDIum translation

A dedicated CPU service for MIDIum's selected-language mode. No site or checkout code.
Use Python 3.12. Build with `pip install -r requirements.txt && python build.py` and run `sh run.sh`.
The health check is /healthz. Requests use POST /d/translate. No account credentials, database, storage volume or access logs are needed. One model is resident at a time to fit the free instance.
Argos Translate language packs come from the pinned Argos Open Tech package index URLs and are downloaded only at build time. Retain each model’s metadata, README, and original credits. OPUS-MT by Jörg Tiedemann and Santhosh Thottingal (EAMT 2020), CC BY 4.0 where specified in the package. The model inputs and outputs are not sent to the model distributors.
