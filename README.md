# Perhekalenteri

Kalenteri-PWA iPhonelle. Ei build-vaihetta: pelkkää HTML:ää, CSS:ää ja JavaScriptiä.

## Ominaisuudet
- Useita ryhmiä (värikoodattu, ryhmiä voi piilottaa/näyttää)
- Kuukausi-, viikko- ja päivänäkymä (pyyhkäise vaihtaaksesi jaksoa)
- Tapahtumat: ajankohta tai koko päivä, muistiinpanot, jopa 4 kuvaa, muistutus
- Jakaminen perheelle liittymiskoodilla (Firebase)
- Toimii offline-tilassa ja asennetaan kotinäytölle

## 1. Kokeile paikallisesti
```bash
python3 -m http.server 8765
```
Avaa http://localhost:8765. Ilman Firebasea sovellus tallentaa tiedot vain tähän laitteeseen.

## 2. Ota jakaminen käyttöön (ilmainen)
1. Mene osoitteeseen https://console.firebase.google.com ja luo projekti (Analytics ei tarvita).
2. **Build → Authentication → Get started → Email/Password → Enable.**
3. **Build → Firestore Database → Create database** (production mode, sijainti esim. `eur3`).
4. Firestoren **Rules**-välilehdellä liitä tiedoston `firestore.rules` sisältö ja paina Publish.
5. **Project settings → Your apps → Web (`</>`)**: rekisteröi sovellus ja kopioi `firebaseConfig`.
6. Liitä arvot tiedostoon `config.js` (`export const firebaseConfig = {...}`).

Kuvia ei tallenneta Firebase Storageen (se vaatii maksullisen tason). Ne pienennetään ja
tallennetaan tapahtuman mukana Firestoreen. Ilmainen taso riittää perheen käyttöön
(1 GiB tallennustilaa, 50 000 lukua päivässä).

## 3. Julkaise netissä (ilmainen)
iPhone tarvitsee https-osoitteen, jotta sovelluksen voi asentaa. Helpoimmat vaihtoehdot:
- **GitHub Pages**: vie tiedostot repositorioon ja ota Pages käyttöön.
- **Firebase Hosting**: `npm i -g firebase-tools && firebase init hosting && firebase deploy`.

Lisää julkaisun osoite Firebasessa kohtaan **Authentication → Settings → Authorized domains**.

## 4. Asenna iPhonelle
Avaa osoite Safarissa → Jaa-painike → **Lisää Koti-valikkoon**.

## Perheen jakaminen
1. Ensimmäinen käyttäjä luo tunnuksen ja ryhmän (☰ → Uusi ryhmä).
2. Ryhmän kohdalla näkyy liittymiskoodi ja **Jaa**-painike.
3. Muut luovat tunnuksen ja liittyvät koodilla (☰ → Liity ryhmään).

Kuka tahansa, jolla on koodi, voi liittyä ryhmään, joten jaa koodi vain perheelle.

## Rajoitukset
- **Muistutukset** toimivat vain, kun sovellus on auki. iOS:n taustailmoitukset vaatisivat
  palvelinpuolen ajastuksen, joka ei ole ilmaista.
- Gmail- ja Outlook-kalenteriyhteyttä ei ole vielä tehty.
- Ryhmän poisto on tuettu vain paikallisessa tilassa.
