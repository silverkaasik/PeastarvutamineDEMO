# Peastarvutaja — jagatud ajutine tund

## Käivitamine Visual Studio Code'is
1. Paigalda Node.js LTS.
2. Ava see kaust VS Code'is ja vali **Terminal → New Terminal**.
3. Käivita `npm start`.
4. Ava brauseris `http://localhost:3000`.

Samas Wi-Fi võrgus katsetamiseks ava õpilase seadmes õpetaja arvuti kohalik aadress pordiga 3000, näiteks `http://192.168.1.25:3000`. Windowsi tulemüür võib küsida Node'i võrguühenduse lubamist.

Õpetaja loob tunni ja valib tasemed; soovi korral lülitab sisse 90-sekundilise ajavõistluse. Õpilased liituvad kuuekohalise koodiga. Iga õpilane alustab madalaimast valitud tasemest ning liigub pärast 10 õiget vastust järgmisele valitud tasemele. Küsimused võivad tulla kõigist juba avatud tasemetest, kuid punktid arvestatakse õpilase edenemistaseme järgi. Tunni looja brauser hoiab eraldi haldusvõtit, millega saab tunni sulgeda. Tulemused kustutatakse sulgemisel kohe või hiljemalt 24 tunni jooksul. Tunniandmed on ainult serveri mälus: serveri taaskäivitamine kustutab kõik avatud tunnid.

Õpilane võib valida ka **Mängi üksi**: 90-sekundilise ajavõistluse või ühe valitud taseme ajapiiranguta harjutamise. Üksinda mängu tulemusi serverisse ei saadeta.

See prototüüp on mõeldud õppimiseks ja samas võrgus katsetamiseks. Internetis kasutamiseks tuleb server majutada avalikult. Enne päris kasutust tuleks lisada tugevam päringute kaitse, HTTPS, privaatsusteave ja serveripoolne turvakontroll. Sisestatud hüüdnimi/nimi ja tulemus on tunni ajal nähtavad õpetajale ja teistele osalejatele; lastega katsetades kasuta kokkulepitud nime või hüüdnime.
