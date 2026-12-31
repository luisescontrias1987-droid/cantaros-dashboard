// Mapa POS -> [clave base, costo unitario ya con multiplicador de promo].
// Generado desde vercel-app/index.html (24 nov 2026, weekly_sales real, 58 filas).
// 30 dic 2026: 10005 CLAMATO PARA CERVEZA mapeada a B062 (proporcional 6/8 oz).
export const POS_MAP = {
  "11011": [
    "B024",
    34.0
  ],
  "2007": [
    "B028",
    18.0
  ],
  "7003": [
    "B025",
    33.0
  ],
  "11008": [
    "B014",
    36.0
  ],
  "11001": [
    "B193",
    28.06
  ],
  "10015": [
    "B176",
    55.0
  ],
  "1022002": [
    "B181",
    16.0
  ],
  "16044": [
    "B182",
    16.0
  ],
  "10002": [
    "B181",
    16.0
  ],
  "10001": [
    "B181",
    16.0
  ],
  "10003": [
    "B181",
    16.0
  ],
  "10010": [
    "B181",
    16.0
  ],
  "20001": [
    "B186",
    25.0
  ],
  "12049": [
    "B004",
    48.14
  ],
  "12053": [
    "B004",
    48.14
  ],
  "12050": [
    "B004",
    48.14
  ],
  "12051": [
    "B003",
    32.84
  ],
  "12047": [
    "B001",
    17.16
  ],
  "12002": [
    "B002",
    24.16
  ],
  "16034": [
    "B004",
    144.42
  ],
  "16037": [
    "B003",
    98.52
  ],
  "7007": [
    "B048",
    24.0
  ],
  "7011": [
    "B061",
    50.0
  ],
  "10013": [
    "B067",
    16.0
  ],
  "10012": [
    "B063",
    55.0
  ],
  "10005": [
    "B062",
    24.75
  ],
  "7018": [
    "B062",
    33.0
  ],
  "7002": [
    "B058",
    14.125
  ],
  "7035": [
    "B057",
    110.0
  ],
  "7013": [
    "B055",
    17.0
  ],
  "720006": [
    "B057",
    17.0
  ],
  "7034": [
    "B056",
    17.0
  ],
  "16095": [
    "B047",
    14.792
  ],
  "7008": [
    "B051",
    17.333
  ],
  "10009": [
    "B065",
    6.0
  ],
  "7010": [
    "B057",
    17.0
  ],
  "7009": [
    "B056",
    17.0
  ],
  "10006": [
    "B064",
    6.0
  ],
  "10007": [
    "B064",
    6.0
  ],
  "10008": [
    "B064",
    6.0
  ],
  "7005": [
    "B060",
    14.125
  ],
  "7036": [
    "B052",
    18.5
  ],
  "7012": [
    "B052",
    18.5
  ],
  "2024": [
    "B014",
    36.0
  ],
  "13027": [
    "B112",
    26.56
  ],
  "13053": [
    "B073",
    48.3527
  ],
  "13075": [
    "B109",
    9.54
  ],
  "13084": [
    "B106",
    102.44
  ],
  "13069": [
    "B099",
    18.3978
  ],
  "26001": [
    "B057",
    33.0
  ],
  "9006": [
    "B179",
    16.0
  ],
  "9001": [
    "B183",
    14.0
  ],
  "9002": [
    "B183",
    14.0
  ],
  "9005": [
    "B183",
    14.0
  ],
  "9004": [
    "B183",
    14.0
  ],
  "9013": [
    "B183",
    14.0
  ],
  "9007": [
    "B177",
    13.0
  ],
  "9010": [
    "B183",
    14.0
  ],
  // Agregado 9 dic 2026: 22 claves POS que ya existen en products
  // (cruce por nombre normalizado exacto contra la base en vivo).
  // Formato igual: [clave base, costo_unitario de products].
  "1003": [
    "B017",
    30.0
  ],
  "1011": [
    "B015",
    36.0
  ],
  "11002": [
    "B035",
    18.0
  ],
  "14033": [
    "B172",
    22.0
  ],
  "16096": [
    "B050",
    22.0
  ],
  "16113": [
    "B018",
    26.0
  ],
  "16124": [
    "B014",
    36.0
  ],
  "16133": [
    "B030",
    29.0
  ],
  "16140": [
    "B055",
    17.0
  ],
  "16141": [
    "B056",
    17.0
  ],
  "16142": [
    "B057",
    17.0
  ],
  "16143": [
    "B058",
    14.125
  ],
  "16144": [
    "B059",
    15.625
  ],
  "16147": [
    "B047",
    14.792
  ],
  "16148": [
    "B048",
    24.0
  ],
  "16150": [
    "B051",
    17.333
  ],
  "16151": [
    "B052",
    18.5
  ],
  "16162": [
    "B180",
    11.0
  ],
  "6009": [
    "B013",
    55.0
  ],
  "7014": [
    "B049",
    22.0
  ],
  "7015": [
    "B059",
    15.625
  ],
  "7020": [
    "B016",
    30.0
  ],
  // Agregado 30 dic 2026 noche: mapeo de bebidas con Joms uno por uno
  // (menu-bebidas-cafe-nuevo/sin-mapear-para-joms.md). Costo = maestro
  // products (Supabase-Cantaros-Esquema.sql) o cálculo de receta documentado
  // en Archivo-Maestro-Cantaros-actualizado-30dic2026.xlsx hoja Mapeo_Bebidas_30dic.
  // Botella con servicio = botella + 3 refrescos ($42); hielo sin costo en maestro.
  // Costo null = sin base de costo todavía (no inventado): 10019, 10018, 13083, 12001.
  "10019": ["B181", null], // JARRA LIMONADA
  "26002": ["B056", 84.0], // LATA 7X199
  "12048": ["B003", 32.84], // 1LT CANTARITO DE LA CASA
  "12004": ["B002", 24.16], // CANTARITO PEPINO
  "16106": ["B061", 50.0], // CAGUAMA MILLER
  "14032": ["B090", 635.0], // BT 7 LEGUAS BLANCO
  "12046": ["B011", 310.37], // 10L CANTARITO DE LA CASA
  "12057": ["B008", 140.41], // 3L CANTARO SABORES
  "12003": ["B002", 24.16], // CANTARITO MARACUYA
  "12056": ["B007", 94.51], // 3L CANTARO ORIGINAL
  "1420004": ["B110", 152.0], // TEQUILA DE LA MONTANA
  "16115": ["B003", 32.84], // CANTARITO ORIGINAL 1LT
  "13080": ["B107", 30.46], // MEZCAL LLORON
  "13057": ["B077", 37.09], // DOBEL DIAMANTE COPEO
  "16058": ["B001", 17.16], // CANTARITO ORIGINAL
  "16110": ["B080", 732.0], // BOT 1800 CRISTALINO
  "16116": ["B004", 48.14], // CANTARITO SABORES 1LT
  "12035": ["B011", 1147.3], // 10L DON JULIO 70 ORIGINAL
  "7016": ["B054", 17.0], // CARTA CAGUAMITA
  "16180": ["B004", 144.41], // PROMO SABORES 3X2
  "14002": ["B116", 1057.0], // BT BUCHANANS 18
  "14008": ["B136", 558.0], // BT OLDPAR
  "12006": ["B010", 232.69], // 5L CANTARITOS SABORES
  "12045": ["B009", 156.18], // 5L CANTARITO DE LA CASA
  "16059": ["B002", 24.16], // CANTARITO FRUTOS
  "12055": ["B005", 54.26], // CAZUELA
  "1920003": ["B185", 20.96], // CAFE CAPUCCINO
  "13077": ["B109", 6.51], // TEQUILA DE LA CASA
  "12052": ["B004", 48.14], // 1LT CANTARITO PEPINO
  "14030": ["B078", 669.0], // BT MAESTRO DOBEL
  "11013": ["B027", 35.75], // CARAJILLO
  "16054": ["B045", 26.03], // 4 SHOTS TEQUILA
  "16101": ["B054", 17.0], // CAGUAMITA CARTA
  "9021": ["B183", 60.0], // RED BULL
  "16061": ["B002", 24.16], // CANTARITO PEPINO
  "16169": ["B183", 14.0], // COCA COLA
  "14007": ["B134", 487.0], // BT ETIQUETA NEGRA
  "16097": ["B112", 491.0], // BT 400 CONEJOS
  "10018": ["B193", null], // PIÑADA
  "14010": ["B138", 279.0], // BT ETIQUETA ROJA
  "14009": ["B140", 425.0], // BT JACK DANIELS
  "16145": ["B060", 14.125], // VICTORIA
  "16179": ["B003", 98.51], // PROMO ORIGINAL 3X2
  "12054": ["B004", 48.14], // 1LT CANTARITO JAMAICA
  "9009": ["B183", 14.0], // MUNDET
  "11003": ["B029", 16.0], // MOJITO
  "2005": ["B030", 29.0], // MARGARITA
  "11014": ["B038", 21.0], // CLERICOT
  "716096": ["B051", 17.333], // NEGRA MODELO
  "19005": ["B186", 17.0], // CAFE AMERICAN0
  "13076": ["B079", 40.81], // 1800 CRISTALINO
  "16154": ["B065", 6.0], // PREPARADO CHAMUCA MILLER
  "16040": ["B135", 30.52], // OLDPARR
  "9003": ["B183", 14.0], // SPRITE
  "16005": ["B111", 26.56], // 400 CONEJOS COPEO
  "9012": ["B183", 14.0], // 7UP
  "13083": ["B139", null], // REMY MARTIN
  "7033": ["B052", 18.5], // XX ULTRA
  "11015": ["B038", 21.0], // SANGRIA DE LA CASA
  "13003": ["B115", 64.32], // BUCHANANS 18 COPEO
  "13059": ["B095", 28.57], // 1800 REP. COPEO
  "16168": ["B182", 16.0], // AGUAS FRESCAS DE SABORES
  "16015": ["B027", 35.75], // CARAJILLO
  "16164": ["B181", 16.0], // LIMONADA NATURAL
  "16060": ["B002", 24.16], // CANTARITO MARACUYA
  "16163": ["B181", 16.0], // LIMONADA MINERAL
  "11021": ["B042", 15.0], // BABY MANGO
  "11017": ["B040", 13.0], // SHOT MORITA
  "20005": ["B061", 50.0], // MILLER
  "2003": ["B026", 44.0], // NEGRONI
  "16043": ["B193", 47.58], // PIÑA COLADA C/BAILEYS
  "12001": ["B038", null], // JARRA CLERICOT
  "13001": ["B113", 186.06], // BLUE LABEL COPEO
  "16094": ["B083", 26.66], // TRADICIONAL CRISTALINO
  "16030": ["B107", 30.46], // MEZCAL LLORON COPEO
  "13015": ["B135", 30.52], // OLD PAR COPEO
  "16010": ["B097", 18.44], // TRADICIONAL REPOSADO COPEO
  "10016": ["B183", 14.0], // TE SHAKE
  "7006": ["B046", 22.0], // STELLA ARTOIS
  "13067": ["B085", 36.85], // HERRADURA REP. COPEO
  "16064": ["B030", 29.0], // MARGARITA SABORES
  "11019": ["B043", 19.0], // SHOT PASSION
  "16173": ["B183", 14.0], // SPRITE
  "16042": ["B137", 14.02], // ETIQUETA ROJA
  "16013": ["B038", 21.0], // CLERICOT
  "13017": ["B139", 22.65], // JACK DANIELS COPEO
  "13065": ["B101", 9.76], // JOSE CUERVO ESP. COPEO
  "9020": ["B183", 14.0], // JARRITOS TUTIFRUTI
  "16153": ["B063", 55.0], // CLAMATO GDE CON CARNE
  "13025": ["B151", 9.52], // BACARDI BCO COPEO
  "16125": ["B015", 36.0], // PINA PASSION
  "16170": ["B183", 14.0], // COCA LIGHT
  "9008": ["B183", 14.0], // GINGER ALE
  "2008": ["B034", 22.0], // ESPRESSO MARTINI
  "16126": ["B016", 30.0], // LA CARMESSI
  "16156": ["B064", 6.0], // CUBANO
  "16020": ["B129", 28.27], // BUCHANANS 12
  "16161": ["B179", 16.0], // AGUA NATURAL 1LT
  "16051": ["B073", 48.35], // DJ 70 COPEO
  "7004": ["B034", 22.0], // EXPRESSO MARTINI DARK
  "11012": ["B024", 34.0], // MARTINI SABORES
  "13045": ["B167", 22.77], // JAGGERMAISTER COPEO
  "13019": ["B137", 14.02], // ETIQUETA ROJA COPEO
  "13043": ["B165", 19.52], // BAILEYS COPEO
  "11005": ["B145", 48.91], // GIN TONIC
  "13009": ["B129", 28.27], // BUCHANANS 12 COPEO
  "16002": ["B044", 13.0], // SHOT COCO PASION
  "16160": ["B176", 55.0], // AGUA DE PIEDRA NATURAL
  "16178": ["B183", 14.0], // 7UP
  "16047": ["B093", 27.68], // PATRON PLATA
  "16006": ["B031", 19.0], // DAIQUIRI FRAPPE
  "2006": ["B030", 29.0], // MEZCALITA
  "10017": ["B068", 22.5], // CARNE SECA
  "10004": ["B062", 33.0], // CLAMATO PREPARADO
  "13061": ["B089", 35.07], // 7 LEGUAS BCO. COPEO
  "16167": ["B181", 16.0], // JAMAICA CON CARDOMOMO
  "9019": ["B183", 14.0], // SANGRIA CASERA
  "9011": ["B183", 14.0], // PEPSI BLACK
  "16041": ["B139", 22.65], // JACK DANIELS
  "16021": ["B103", 8.04], // JALICIENSE
  "11020": ["B041", 13.0], // SHOT JAMAICA FUEGO
  "16157": ["B064", 6.0], // MICHELADO
  "1216038": ["B003", 83.7], // EXTRA DON JULIO 70
  "9023": ["B183", 14.0], // REFRESCO EMPLEADO
  "16172": ["B183", 14.0], // FANTA
  "16171": ["B183", 14.0], // COCA SIN AZUCAR
  "16155": ["B064", 6.0], // VASO CHAMUCA
  "910017": ["B178", 22.0], // AGUA TONICA O QUINA
  "16184": ["B145", 26.91], // TANQUERAY COPEO
  // Postres 30 dic 2026: Joms costo $60, venta $150. Base generica B191 Postre del dia (grupo Postres); flan B190.
  "15020": ["B191", 60.0], // HELADO COCO
  "15011": ["B191", 60.0], // COPA VAINILLA FRESA
  "15013": ["B191", 60.0], // COPA CAPUCHINO
  "15014": ["B191", 60.0], // COPA NUEZ
  "15021": ["B191", 60.0], // HELADO ELOTE
  "15015": ["B191", 60.0], // COPA ZARZAMORA
  "15017": ["B191", 60.0], // HELADO PINA
  "15018": ["B191", 60.0], // HELADO MELON
  "15004": ["B190", 60.0], // FLAN
  "15003": ["B191", 60.0], // PASTEL DE CHOCOLATE
  "15019": ["B191", 60.0], // HELADO NARANJA
  "15005": ["B191", 60.0], // PASTEL LOTUS
  "15006": ["B191", 60.0], // POSTRE DEL DIA
  "15002": ["B191", 60.0], // CARLOTA
};
