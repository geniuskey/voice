// 철자 규칙이 틀리게 읽는 흔한 영어 낱말의 발음(흔한 낱말 8500개와 따로 고른 낱말 1204개 가운데 2647개). scripts/enwords.ts가 만든 파일이라 손으로 고치지 않는다.
// 한 글자가 한 소리다(english.ts의 decodeWord가 IPA로 푼다). 발음의 출처는 CMU 발음 사전이고, 아래는 그 저작권·허가 문구다.
/*!
  Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved.

  Redistribution and use in source and binary forms, with or without
  modification, are permitted provided that the following conditions
  are met:

  1. Redistributions of source code must retain the above copyright
     notice, this list of conditions and the following disclaimer.
     The contents of this file are deemed to be source code.

  2. Redistributions in binary form must reproduce the above copyright
     notice, this list of conditions and the following disclaimer in
     the documentation and/or other materials provided with the
     distribution.

  This work was supported in part by funding from the Defense Advanced
  Research Projects Agency, the Office of Naval Research and the National
  Science Foundation of the United States of America, and by member
  companies of the Carnegie Mellon Sphinx Speech Consortium. We acknowledge
  the contributions of many volunteers to the expansion and improvement of
  this dictionary.

  THIS SOFTWARE IS PROVIDED BY CARNEGIE MELLON UNIVERSITY ``AS IS'' AND
  ANY EXPRESSED OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
  THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
  PURPOSE ARE DISCLAIMED.  IN NO EVENT SHALL CARNEGIE MELLON UNIVERSITY
  NOR ITS EMPLOYEES BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
  SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
  LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
  DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
  THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
  (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
  OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/
export const EN_WORDS = `
aaron 'Er@n abigail 'ab@,gel abraham 'ebr@,ham abroad @'brOd absence 'abs@ns absent 'abs@nt absolutely ,abs@'lutli absorb @b'zOrb abstract ab'strakt abusive @'byusIv abyss @'bIs
acceleration ,ak,sElR'eS@n access 'ak,sEs accessible ak'sEs@b@l accompanied @'kVmp@nid accompany @'kVmp@ni accurate 'akyR@t ache ek achieve @'Civ acid 'as@d acknowledge ak'nAlIJ acoustic @'kustIk
acquainted @'kwentId acquire @'kwYR acquitted @'kwItId active 'aktIv activities ak'tIv@tiz activity ak'tIv@ti actual 'akC@w@l actually 'ak,Cu@li adam 'ad@m address 'a,drEs addressed @'drEst
adidas @'did@s admire ad'mYr admired @d'mYRd adobe @'dobi adriano Adri'Ano advantage ad'vantIJ adventures ad'vEnCRz adventurous ad'vEnCR@s advice ad'vYs afar @'fAr afghanistan af'gan@,stan
africa 'afr@kA african 'afr@k@n afterwards 'aftRwRdz agency 'eJ@nsi agent 'eJ@nt aggressive @'grEsIv agricultural ,agr@'kVlCR@l agriculture 'agrI,kVlCR ahead @'hEd aircraft 'Er,kraft aisle Yl
alabama ,al@'bam@ albania al'beni@ albert 'albRt albuquerque 'alb@kRki alcohol 'alk@,hAl alex 'al@ks alexander ,al@g'zandR alexis @'lEksIs algeria al'JIri@ algerian al'JIri@n algiers al'JIrz
algorithm 'algR,ID@m ali 'Ali alibi 'al@,bY alien 'eli@n alive @'lYv allah 'Al@ allen 'al@n allies 'alYz alligator 'al@,getR allow @'lW allowance @'lW@ns ally 'alY almond 'Am@nd almost 'Ol,most
alongside @'lON'sYd alphabet 'alf@,bEt already Ol'rEdi alright ,Ol'rYt also 'Olso alternative Ol'tRn@tIv although ,Ol'Do altitude 'alt@,tud alto 'alto altogether ,Olt@'gEDR alvarez 'alvR,Ez
alveolar al'vi@lR amateur 'am@,tR amazed @'mezd amazon 'am@,zAn ambassador am'bas@dR ambidextrous ,amb@'dEkstr@s ambiguous am'bIgyu@s ambition am'bIS@n ambitious am'bIS@s ambulance 'amby@l@ns
amelia @'mily@ amen e'mEn america @'mEr@k@ american @'mEr@k@n among @'mVN amongst @'mVNst amputated 'ampy@,tetId amsterdam 'amstR,dam amy 'emi analog 'an@,lOg analogue 'an@,lOg analysis @'nal@s@s
analyzed 'an@,lYzd ancestors 'an,sEstRz ancestry 'ansEstri anchorage 'aNkR@J ancient 'enC@nt anderson 'andRs@n andrea 'an,dri@ angel 'enJ@l angela 'anJ@l@ angeles 'anJ@lIs anger 'aNgR animal 'an@m@l
anime ,anI'me anna 'an@ answer 'ansR antarctica ,an'tArktIk@ anti 'an,ti antibiotics ,antibY'AtIks anticipate an'tIs@,pet antique an'tik antonio an'to,nio anxiety aN'zY@ti anxious 'aNkS@s
anybody 'Enib@di anymore ,Eni'mOr anything 'Eni,TIN apparent @'pEr@nt appeal @'pil appear @'pIr applauded @'plOdId applause @'plOz apply @'plY appreciate @'priSi,et appreciation @,priSi'eS@n
approach @'proC appropriate @'propri@t approve @'pruv approximately @'prAks@m@tli april 'epr@l arab 'ar@b arabia @'rebi@ arabic 'ar@bIk architect 'Ark@,tEkt architecture 'Ark@,tEkCR area 'Eri@
argentina ,ArJ@n'tin@ argue 'Argyu argument 'Argy@m@nt aria 'Ari@ arise R'Yz aristotle 'Er@,stAt@l arizona ,ErI'zon@ arkansas 'Ark@n,sA armchair 'Arm,CEr armenian Ar'mini@n aroma R'om@ arose R'oz
around R'Wnd arrange R'enJ arrest R'Est arrive R'Yv arrogance 'Er@g@ns arrogant 'Er@g@nt article 'Art@k@l articulate Ar'tIky@,let articulation ,ArtIky@'leS@n artist 'Art@st artistic Ar'tIstIk
asap 'e,sap ashamed @'Semd ashore @'SOr asia 'eZ@ asian 'eZ@n asparagus @'spEr@g@s aspect 'a,spEkt aspirin 'asprIn ass as assist @'sIst associate @'sosi@t associated @'sosi,etId association @,sosi'eS@n
assumed @'sumd assuming @'sumIN assure @'SUr asteroid 'astR,Qd asthma 'azm@ astronomers @'strAn@mRz asylum @'sYl@m atheist 'eTi@st athletic aT'lEtIk atlas 'atl@s atmosphere 'atm@,sfIr attorney @'tRni
attract @'trakt audience 'Adi@ns audio 'Adi,o aurora R'Or@ australia O'strely@ australian O'strely@n authority @'TOr@ti automatically ,Ot@'matIkli automobile 'Ot@mo,bil ava 'ev@ avatar 'av@,tAr
average 'avRIJ avery 'evRi avid 'av@d avocado ,av@'kAdo awaiting @'wetIN awake @'wek award @'wOrd aware @'wEr awesome 'As@m awfully 'Afli awoke @'wok azerbaijan ,AzRbY'JAn babysit 'bebisIt bach bAk
backpack 'bak,pak backyard 'ba,kyArd bacon 'bek@n bacteria bak'tIri@ badminton 'bad,mInt@n baghdad 'bagdad baguette ,ba'gEt bakery 'bekRi ballet ba'le bamboo bam'bu banana b@'nan@ banged baNd
banging 'baNIN bangkok baN'kAk bangladesh 'baNl@,dES bankruptcy 'baNkr@psi banquet 'baNkw@t barbecue 'bArbI,kyu barcelona ,bArsI'lon@ barefoot 'bEr,fUt bargain 'bArg@n bartender 'bAr,tEndR
baseball 'bes'bOl basic 'besIk basis 'bes@s basketball 'bask@t,bOl bathed beDd bathing 'beDIN batman 'bat,man beard bIrd bearing 'bErIN beautifully 'byut@fli become bI'kVm bedtime 'bEd,tYm
beethoven 'betov@n beforehand bI'fOr,hand began bI'gan begin bI'gIn behavior bI'hevyR behaviour bI'hevyR beijing ,be'ZIN beings 'biINz belgium 'bElJ@m bella 'bEl@ belonged bI'lONd belongings bI'lONINz
beloved bI'lVvd beneath bI'niT beneficial ,bEn@'fIS@l benefit 'bEn@fIt benjamin 'bEnJ@m@n bennett 'bEn@t berlin bR'lIn beside bI'sYd beverly 'bEvRli beyonce bI,yOn'se beyond bI'And biased 'bY@st
bible 'bYb@l bicycle 'bYsIk@l biden 'bYd@n bilingual bY'lINgw@l binary 'bYnRi binoculars b@'nAky@lRz birmingham 'bRmIN,ham biscuits 'bIsk@ts bizarre b@'zAr blida 'blYd@ blood blVd blueberry 'blu,bEri
bodyguard 'bAdi,gArd bogota ,bog@'tA bombay bAm'be bookshop 'bUk,SAp boris 'bOrIs both boT bother 'bADR bouquet bu'ke bourgeois bUrZ'wA boutique bu'tik bowling 'bolIN boyfriend 'bQ,frEnd bra brA
bracelet 'bresl@t bradley 'bradli brahms brAmz brains brenz bravo 'brAvo brazil br@'zIl brazilian br@'zIly@n break brek breakfast 'brEkf@st breast brEst breathed briDd breathing 'briDIN
brethren 'brEDr@n brian 'brY@n brilliant 'brIly@nt bringing 'brININ broad brOd broadcast 'brOd,kast browser 'brWzR bryan 'brY@n budapest 'bud@,pEst buddha 'bud@ buddhism 'budIz@m buddhist 'bud@st
budget 'bVJIt bullet 'bUl@t bullied 'bUlid bullseye 'bulzY bullshit 'bUl,SIt bully 'bUli burger 'bRgR buried 'bErid burrito bR'ito bury 'bEri buses 'bVsIz business 'bIzn@s businessman 'bIzn@,sman
busy 'bIzi butcher 'bUCR butterfly 'bVtR,flY button 'bVt@n caesar 'sizR cafe k@'fe cairo 'kYro calculate 'kalky@,let calculus 'kalky@l@s calcutta ,kal'kVt@ calendar 'kal@ndR california ,kal@'fOrny@
calories 'kalRiz cambridge 'kembrIJ campaign kam'pen campbell 'kamb@l campfire 'kamp,fYR can't kant canaan 'ken@n canadian k@'nedi@n canary k@'nEri cannot 'kanAt canoe k@'nu canteen kan'tin
capable 'kep@b@l capitalism 'kapIt@,lIz@m capitalist 'kap@t@lIst cappuccino ,ka,pu'Cino caramel 'kEr@m@l career kR'Ir carefully 'kErf@li carelessness 'kErl@sn@s caribbean kR'Ibi@n carlos 'kArlos
carol 'kar@l carolina ,kEr@'lYn@ caroline 'kEr@,lYn carolyn 'kEr@lIn carpenter 'kArp@ntR carriage 'karIJ cartoon kAr'tun casablanca ,kas@'blaNk@ cashier ka'SIr casino k@'sino castillo ,ka'stio
casual 'kaZ@w@l catalogue 'kat@,lOg category 'kat@,gOri caterpillar 'kat@,pIlR cathedral k@'Tidr@l catherine 'kaTR@n catholic 'kaTlIk cauliflower 'kAl@,flWR celebration ,sEl@'breS@n cello 'CElo
celsius 'sElsi@s cement s@'mEnt cemetery 'sEm@,tEri centimeters 'sEnt@,mitRz central 'sEntr@l centre 'sEntR century 'sEnCRi cereal 'sIri@l ceremony 'sEr@,moni certainly 'sRt@nli certificate sR'tIfIk@t
chaebol 'Ceb@l chamber 'CembR champagne Sam'pen champion 'Campi@n chanel S@'nEl chaos 'keAs character 'kErIktR characteristic ,kEr@ktR'IstIk charismatic kErIz'matIk charity 'CErIti charlotte 'SArl@t
chauffeur So'fR chavez 'SAvEz cheeseburger 'CizbRgR chemistry 'kEm@stri cheryl 'SEr@l chevrolet ,SEvr@'le chicago S@'kA,go childhood 'CYld,hUd chile 'CIli chilly 'CIli chimpanzee CIm'panzi china 'CYn@
chinese CY'niz chloe 'kloi chocolate 'COkl@t choir 'kwYR choose Cuz chopin 'Sopan chris krIs christ krYst christian 'krIsC@n christianity ,krIsCi'anIti christina krI'stin@ christine krI'stin
chrysler 'krYslR church CRC cigar sI'gAr cigarette ,sIgR'Et cincinnati ,sIns@'nati cinderella ,sIndR'El@ circumstances 'sRk@m,stans@z citizen 'sIt@z@n civilians s@'vIly@nz clarify 'klEr@,fY
clarinet ,klEr@'nEt classified 'klas@,fYd claus klOz claustrophobic ,klOstr@'fobIk clearly 'klIrli cleveland 'klivl@nd cliche kli'Se client 'klY@nt climate 'klYm@t climb klYm closely 'klosli
closest 'klos@st clothing 'kloDIN clumsy 'klVmzi coca 'kok@ cocaine ko'ken coconut 'kok@,nVt coffee 'kAfi coincidence ko'InsId@ns cola 'kol@ collapse k@'laps collect k@'lEkt college 'kAlIJ
cologne k@'lon colombia k@'lVmbi@ colonel 'kRn@l colonial k@'loni@l colorado ,kAlR'Ado colored 'kVlRd colorful 'kVlRf@l colors 'kVlRz colour 'kVlR coma 'kom@ comb kom combined k@m'bYnd
comedian k@'midi@n comet 'kAm@t comfort 'kVmfRt comma 'kAm@ comment 'kAmEnt committee k@'mIti commonly 'kAm@nli commotion k@'moS@n communication k@,myun@'keS@n communism 'kAmy@,nIz@m
communist 'kAmy@n@st company 'kVmp@,ni comparison k@m'pEr@s@n compass 'kVmp@s compelled k@m'pEld competing k@m'pitIN completed k@m'plit@d completely k@m'plitli compliment 'kAmpl@mEnt
comprehend ,kAmpri'hEnd comprehensive ,kAmpri'hEnsIv conceal k@n'sil conceited k@n'sit@d concept 'kAnsEpt concerto k@n'CErto concluded k@n'klud@d conditioner k@n'dIS@nR conduct 'kAnd@kt
conducted k@n'dVkt@d confess k@n'fEs confined k@n'fYnd confront k@n'frVnt confucius k@n'fyuS@s congratulate k@n'graC@,let connecticut k@'nEt@k@t conquer 'kANkR conscience 'kAnS@ns
conscientious ,kAnSi'EnS@s conscious 'kAnS@s consequence 'kAns@kw@ns consequences 'kAns@,kwEns@z conservative k@n'sRv@tIv consider k@n'sIdR considerably k@n'sIdR@bli considerate k@n'sIdR@t
consideration k@n,sIdR'eS@n conspiracy k@n'spIr@si constant 'kAnst@nt consumed k@n'sumd contact 'kAn,takt contagious k@n'teJ@s contain k@n'ten contemporary k@n'tEmpR,Eri context 'kAntEkst
continuously k@n'tInyu@sli contracted 'kAntrakt@d contradict ,kAntr@'dIkt contrary 'kAntrEri contribute k@n'trIbyut control k@n'trol controversial ,kAntr@'vRS@l convenience k@n'viny@ns
convenient k@n'viny@nt convey k@n've cooperate ko'ApR,et cooperation ko,ApR'eS@n cooperative ko'ApR,etIv coordinate ko'Ord@,net copenhagen 'kop@n,heg@n corporate 'kOrpR@t corporations ,kOrpR'eS@nz
correct kR'Ekt corridor 'kOr@dR corrupt kR'Vpt corruption kR'VpS@n cost kAst cough kAf countryside 'kVntri,sYd coup ku courage 'kR@J courageous kR'eJ@s courses 'kOrs@z courteous 'kRti@s
courtesy 'kRt@si courtyard 'kOrt,yArd coward 'kWRd cowboy 'kW,bQ coworkers 'ko'wRkRz cozy 'kozi crawled krOld crawling 'krOlIN create kri'et creation kri'eS@n creative kri'etIv creativity ,krie'tIv@ti
crescendo krI'SEndo crisis 'krYs@s criticism 'krItI,sIz@m croatia kro'eS@ croatian kro'eS@n croissant ,kwA'sAnt cruel 'kru@l cruelty 'krulti cruz kruz cucumber 'kyuk@mbR cuisine kwI'zin cupboard 'kVbRd
curiosity ,kyUri'As@ti currency 'kR@nsi current 'kR@nt curry 'kVri cursed kRst cursing 'kRsIN cushion 'kUS@n customer 'kVst@mR czech CEk dakota d@'kot@ dallas 'dal@s damiano dAmi'Ano danger 'denJR
dania 'deny@ daniel 'dany@l danielle ,dani'El danish 'denIS daphnis 'dafn@s david 'devId davis 'dev@s deadline 'dEd,lYn deaf dEf dealt dElt dearly 'dIrli deborah 'dEbR@ debra 'dEbr@ debris d@'bri
decade dE'ked decent 'dis@nt decided ,dI'sYdId deciding ,dI'sYdIN decisive dI'sYsIv decline dI'klYn decorate 'dEkR,et dedication ,dEd@'keS@n deepest 'dip@st deeply 'dipli deficit 'dEf@s@t define dI'fYn
definite 'dEf@n@t definition ,dEf@'nIS@n delaware 'dEl@,wEr deleted dI'lit@d delhi 'dEli deliberately dI'lIbR@tli delicate 'dEl@k@t deliver dI'lIvR democratic ,dEm@'kratIk demon 'dim@n
demonstration ,dEm@n'streS@n denied dI'nYd denise dI'nis denmark 'dEn,mArk dennis 'dEnIs dentist 'dEnt@st deny dI'nY depressed dI'prEst depressing dI'prEsIN deprived dI'prYvd derived dR'Yvd
descartes de'kArt described dI'skrYbd designated 'dEzIg,netId desperate 'dEsprIt dessert dI'zRt detained dI'tend detroit dI'trQt device dI'vYs devil 'dEv@l devoted dI'votId diabetes ,dY@'bitiz
diabetic ,dY@'bEtIk diagnosed ,dY@g'nost diagnosis ,dY@g'nos@s dialect 'dY@,lEkt dialed 'dY@ld dialogue 'dY@,lOg diana dY'an@ diane dY'an diaphragm 'dY@,fram diarrhea ,dYR'i@ diary 'dYRi diaz 'di,az
dictator dIk'tetR dictionary 'dIkS@,nEri diego di'ego differently 'dIfr@ntli difficulty 'dIf@k@lti dignity 'dIgn@ti dinar dI'nAr dinosaur 'dYn@,sOr dior ,di'Or diphthong 'dIf,TON diplomat 'dIpl@,mat
direct dR'Ekt direction dR'EkS@n disabled dI'seb@ld disagree dIs@'gri disagreed dIs@'grid disappear ,dIs@'pIr disappearance ,dIs@'pIr@ns disappoint ,dIs@'pQnt discharged dIs'CArJd discipline 'dIs@pl@n
discourage dI'skRIJ discover dI'skVvR discreet dI'skrit discuss dI'skVs disease dI'ziz disgrace dIs'gres dishonest dI'sAn@st dishwasher 'dIS,wASR disliked dI'slYkt dismissed dI'smIst disney 'dIzni
disneyland 'dIzni,land disorder dI'sOrdR disorganized dI'sOrg@,nYzd disoriented dI'sOri,EntId displeased dI'splizd disposal dI'spoz@l disrespectful ,dIsrI'spEktf@l dissatisfied dI'sat@,sfYd
distance 'dIst@ns distant 'dIst@nt distinct dI'stINkt distinction dI'stINkS@n distinguish dI'stINgwIS distress dI'strEs distributed dI'strIby@t@d district 'dIstrIkt diverse dY'vRs divide dI'vYd
divine dI'vYn divorce dI'vOrs document 'dAky@mEnt documents 'dAky@m@nts doghouse 'dOg,hWs doll dAl domain do'men don't dont donald 'dAn@ld donate 'do,net donations do'neS@nz doorbell 'dOr,bEl
doris 'dOr@s dose dos douglas 'dVgl@s downstairs 'dWn'stErz downtown 'dWn'tWn dozen 'dVz@n dracula 'drakyul@ drama 'drAm@ drastically 'drastIkli drawer drOr drawing 'drOIN dreamt drEmt driven 'drIv@n
drought drWt drowsy 'drWzi dryer 'drYR dubai du'bY duet du'Et duplicate 'dupl@,ket duty 'duti dye dY dyed dYd eager 'igR earliest 'Rli@st earrings 'IrINz ease iz easiest 'izi@st ebay 'i,be
eclipse I'klIps economic ,Ek@'nAmIk ecosystem 'iko,sIst@m edinburgh 'Ed@nbRo edison 'EdIs@n educated 'EJ@,ketId education ,EJ@'keS@n effect I'fEkt effectively I'fEktIvli effort 'EfRt ego 'igo
egypt 'iJ@pt eiffel 'Yf@l einstein 'YnstYn elaborate I'labr@t eleanor 'El@nOr electrician IlEk'trIS@n electricity I,lEk'trIs@ti electron ,I'lEktrAn electronic ,I,lEk'trAnIk element 'El@m@nt
elementary ,El@'mEntri elephant 'El@f@nt elevator 'El@,vetR elias @'lY@s eligible 'El@J@b@l elijah E'lYJ@ elite I'lit else's 'ElsIz elsewhere 'El,swEr elvis 'ElvIs email i'mel embarrass Im'bEr@s
embassy 'Emb@si embrace Em'bres eminem 'Em@n@m emma 'Em@ emotion I'moS@n emotionally I'moSn@li empathy 'Emp@Ti empire 'EmpYR employee Em'plQi enabled E'neb@ld encourage En'kRIJ endangered En'denJRd
endure End'yUr energetic ,EnR'JEtIk energy 'EnRJi engage En'geJ engine 'EnJ@n engineer 'EnJ@'nIr england 'INgl@nd englishman 'INglISm@n enjoyable ,En'JQ@b@l enough I'nVf entertained ,EntR'tend
entertaining ,EntR'tenIN entertainment ,EntR'tenm@nt enthusiasm In'Tuzi,az@m enthusiastic In,Tuzi'astIk entitled En'tYt@ld entrance 'Entr@ns entrepreneur ,Antr@pr@'nR envelope 'Env@,lop
environment In'vYr@nm@nt environmental In,vYr@n'mEnt@l epidemic ,Ep@'dEmIk episode 'Ep@,sod equal 'ikw@l equally 'ikw@li equipped I'kwIpt era 'Er@ erupted ,i'rVptId escape I'skep escorted E'skOrtId
esophagus I'sAf@g@s espresso ,E'sprEso essential E'sEnS@l essentially E'sEnS@li estate I'stet esteem @'stim eternal I'tRn@l ethan 'iT@n ethiopia ,iTi'opi@ europe 'yUr@p european ,yUr@'pi@n
euros 'yu,roz eva 'iv@ evacuate I'vaky@,et evelyn 'Ev@l@n even 'ivIn evening 'ivnIN eventually I'vEnC@w@li everest 'EvR@st everybody 'Evri,bAdi everyday 'Evri'de everything 'Evri,TIN evil 'iv@l
evolution ,Ev@'luS@n exaggerating Ig'zaJR,etIN examination Ig,zam@'neS@n excellent 'Eks@l@nt exceptionally Ik'sEpS@n@li excess 'Ek,sEs excited Ik'sYt@d exciting Ik'sYtIN exclusively Iks'klusIvli
executed 'Eks@,kyutId executive Ig'zEky@tIv exercise 'EksR,sYz exhibition ,Eks@'bIS@n expectations ,EkspEk'teS@nz expelled Ik'spEld expenses Ik'spEns@z experience Ik'spIri@ns experiment Ik'spEr@m@nt
expert 'EkspRt expertise ,EkspR'tiz expired Ik'spYrd exploded Ik'splod@d explosion Ik'sploZ@n export 'EkspOrt exposure Ik'spoZR express Ik'sprEs external Ik'stRn@l extinct Ik'stINkt
extinction Ik'stINkS@n extra 'Ekstr@ extraordinary ,Ekstr@'Ord@,nEri extreme Ek'strim eyebrows 'Y,brWz eyesight 'Y,sYt fabulous 'faby@l@s facade f@'sAd facebook 'fes,bUk factory 'faktRi failure 'felyR
fallen 'fAl@n false fOls falsetto fOl'sE,to familiar f@'mIlyR fantastic fan'tastIk fantasy 'fant@si farewell ,fEr'wEl farther 'fArDR fascist 'faSIst fashion 'faS@n fatal 'fet@l father 'fADR
fatigue f@'tig favorite 'fevRIt favour 'fevR favourite 'fevRIt february 'fEby@,wEri feedback 'fid,bak felix 'filIks female 'fi,mel ferrari fR'Ari fever 'fivR fiance fi'An,se figure 'fIgyR
filipino ,fIl@'pino final 'fYn@l finally 'fYn@li finance f@'nans finest 'fYn@st fingernails 'fINgR,nelz fingerprints 'fINgR,prInts firefighters 'fYR,fYtRz firefox 'fYR,fOks fireplace 'fYR,ples
firewood 'fYR,wUd fireworks 'fYr,wRks firing 'fYrIN flamingo fl@'mINgo flood flVd flores 'flO,rEz flowers 'flWRz fluency 'flu@nsi fluent 'flu@nt fluid 'flu@d focus 'fok@s followers 'fAloRz foot fUt
footage 'fUtIJ footprints 'fUt,prInts footsteps 'fUt,stEps forbid fR'bId forbidden 'fOrbId@n forecast 'fOr,kast forehead 'fOrhEd foreign 'fOr@n forever fR'EvR forgave fR'gev forget fR'gEt
forgive fR'gIv fortunate 'fOrC@n@t fortune 'fOrC@n fragile 'fraJ@l frances 'fransIs francis 'frans@s francisco fran'sIsko frankenstein 'fraNk@n,stYn frantically 'frant@k@li frequency 'frikw@nsi
frequent 'frikw@nt freud frQd friday 'frYdi front frVnt frost frOst fuels 'fyu@lz fuji 'fuJi fulfill fUl'fIl function 'fVNkS@n funniest 'fVni@st furry 'fRi further 'fRDR fyodor 'fyodR gabor g@'bOr
gabriel 'gebri@l galaxy 'gal@ksi gandhi 'gAndi garage gR'AZ garcia ,gAr'si@ gas gas gaza 'gAz@ gazelle g@'zEl generally 'JEnR@li generation ,JEnR'eS@n genesis 'JEn@s@s geneva J@'niv@ genius 'Jiny@s
genre 'ZAnr@ gentleman 'JEnt@lm@n gentlemen 'JEnt@lmIn genuine 'JEny@w@n geography Ji'Agr@fi geometry Ji'Am@tri georgia 'JOrJ@ gerald 'JEr@ld german 'JRm@n germanic JR'manIk giant 'JY@nt
gigantic JY'gantIk ginger 'JInJR giraffe JR'af girlfriend 'gRl,frEnd github 'gIth@b glottis 'glAt@s godzilla ,gAd'zIl@ gomez 'gomEz gone gOn gonzalez gAn'zAl@z gorilla gR'Il@ governed 'gVvRnd
government 'gVvRm@nt governor 'gVvRnR gradually 'graJu@li graduate 'graJ@w@t graduated 'graJu,etId graduating 'graJ@,wetIN graduation ,graJu'eS@n grandchildren 'gran,CIldr@n granddaughter 'gran,dOtR
grandfather 'grand,fADR grandma 'grandmA grandpa 'grand,pA grandparents 'grand,pEr@nts great gret gregory 'grEgRi grocery 'grosRi gross gros growling 'grolIN guacamole ,gwAk@'moli guarantee ,gEr@n'ti
gucci 'guCi guidance 'gYd@ns guided 'gYd@d guitar gI'tAr gunshot 'gVn,SAt gustavo g@'stAvo gutierrez gut'yErEz habitat 'hab@,tat halfway 'haf'we hallelujah ,hal@'luy@ halloween ,hal@'win
hamburger 'hambRgR hampshire 'hampSR handbag 'hand,bag handful 'hand,fUl handkerchief 'haNkRCIf handsome 'hans@m handwriting 'han,drYtIN hanged haNd hanging 'haNIN hangover 'haN,ovR hangul 'han,gUl
harassed hR'ast harassing hR'asIN harbour 'hArbR hardware 'hAr,dwEr harmonic hAr'mAnIk harmonica hAr'mAnIk@ harold 'hEr@ld harris 'hErIs harry 'hEri hashtag 'haS,tag hatred 'hetr@d havana h@'van@
hawaii h@'wY,i hawaiian h@'wY@n haydn 'hYd@n hazel 'hez@l headquarters 'hEd,kwOrtRz healthcare 'hElT,kEr heart hArt heartbroken 'hArt,brok@n heavier 'hEviR heavily 'hEv@li hebrew 'hibru
hedgehog 'hEJ,hAg height hYt heir Er helicopter 'hElI,kAptR helium 'hili@m helsinki 'hElsINki herbs Rbz hermes 'hRmiz hermione hRmi'oni hernandez hR'nandEz hero 'hIro heroes 'hIroz herself hR'sElf
hertz hRts hesitation ,hEz@'teS@n himalayas ,hIm@'lY@s himself hIm'sElf hiring 'hYrIN hiroshima ,hIro'Sim@ history 'hIstRi hokkaido ho'kYdo hollywood 'hAli,wUd holmes homz homeland 'hom,land
homemade 'hom'med homesick 'hom,sIk hometown 'hom,tWn homework 'hom,wRk honest 'An@st honey 'hVni honeymoon 'hVni,mun honor 'AnR honour 'AnR hooray hU're horizon hR'Yz@n horrible 'hOr@b@l
horrified 'hOr@,fYd horror 'hOrR horseback 'hOrs,bak hospitalized 'hAspIt@,lYzd hostile 'hAst@l hotel ho'tEl hour 'WR household 'hWs,hold housework 'hW,swRk housing 'hWzIN howard 'hWRd however ,hW'EvR
howling 'hWlIN hughes hyuz humanitarian ,hyu,man@'tEri@n humour 'hyumR hungarian h@N'gEri@n hungary 'hVNgRi hurricane 'hR@,ken hurry 'hRi husband 'hVzb@nd hydrogen 'hYdr@J@n hyena hY'in@
hypothesis hY'pAT@s@s hyundai 'hVn,de iceland 'Ysl@nd icelandic Y'slandIk iconic ,Y'kAnIk icy 'Ysi idaho 'Yd@,ho idea Y'di@ ideal Y'dil identical Y'dEntIk@l identify Y'dEnt@,fY identity Y'dEntI,ti
ideology ,Ydi'Al@Ji idiot 'I,di@t ignorance 'IgnR@ns ignorant 'IgnR@nt ignore ,Ig'nOr illegal ,I'lig@l illegally ,I'lig@li illinois ,Il@'nQ illiterate ,I'lItR@t imaginary ,I'maJ@,nEri
imagination ,I,maJ@'neS@n imam 'Ymam immature ,Im@t'yUr immediate ,I'mi,di@t immigrant 'Im@gr@nt impolite ,Imp@'lYt impress ,Im'prEs improve ,Im'pruv inappropriate ,In@'propriIt incapable ,In'kep@b@l
incheon 'InCOn incline ,In'klYn included ,In'klud@d including ,In'kludIN income 'In,kVm inconvenience ,Ink@n'viny@ns incorrect ,InkR'Ekt increasingly In'krisINli independence ,IndI'pEnd@ns
independent ,IndI'pEnd@nt index 'IndEks indiana ,Indi'an@ indianapolis ,Indi@'nap@lIs individual ,Ind@'vIJ@w@l indonesia ,Indo'niZ@ indonesian ,Indo'niZ@n industrial ,In'dVstri@l industry 'Ind@stri
inevitable ,I'nEv@t@b@l inexpensive ,InIk'spEnsIv infinite 'Inf@n@t influence 'Influ@ns influential ,Influ'EnS@l information ,InfR'meS@n infrastructure ,Infr@'strVkCR ingredient ,In'gridi@nt
inherit ,In'hEr@t inheritance ,In'hEr@t@ns initiative ,I'nIS@tIv injured 'InJRd insect 'In,sEkt insecure 'Ins@kyR inseparable ,In'sEpR@b@l insignificant ,InsIgn'yIfIk@nt inspire ,In'spYr
inspired ,In'spYRd instagram ,Inst@,gram installed ,In'stOld instance 'Inst@ns instant 'Inst@nt instinct 'InstINkt instrument 'Instr@m@nt insurance ,In'SUr@ns intel ,In'tEl intelligible ,In'tEl@J@b@l
intention ,In'tEnC@n intentionally ,In'tEnS@n@li interact ,IntR'akt interest 'Intr@st interfere ,IntR'fIr internal ,In'tRn@l international ,IntR'naS@n@l internet 'IntR,nEt interrupt ,IntR'Vpt
interview 'IntR,vyu into 'Intu intrigued 'Intrigd introduce ,Intr@'dus invaded ,In'ved@d invasion ,In'veZ@n invasive ,In'vesIv investigation ,In,vEst@'geS@n investigator ,In'vEst@,getR
invited ,In'vYt@d inviting ,In'vYtIN iowa 'Y@w@ ipad 'Y,pad iphone 'Y,fon iran ,I'rAn iranian ,I'rAni@n iraq ,I'rAk irene Y'rin irish 'YrIS iron 'YRn irrational ,I'raS@n@l isaac 'Yz@k
isabella ,Iz@'bEl@ islam ,I'slAm islamic ,Iz'lAmIk island 'Yl@nd isolated 'Ys@,let@d isolation ,Ys@'leS@n israel 'Izri@l israeli ,Iz'reli issue 'ISu istanbul ,IstAn'bul italian ,I'taly@n item 'Yt@m
ivan 'Yv@n ivy 'Yvi jacksonville 'Jaks@n,vIl jacob 'Jek@b jacqueline 'Jakw@lIn jaguar 'Ja,gwAr jamal J@'mAl janeiro J@'nE,ro january 'Janyu,Eri japan J@'pan jason 'Jes@n java 'JAv@
javascript 'JAv@,skrIpt jealous 'JEl@s jellyfish 'JEli,fIS jennifer 'JEn@fR jersey 'JRzi jerusalem JR'us@l@m jesse 'JEsi jesus 'Jiz@s jewelry 'Ju@lri jimenez ,hI'mE,nEz johannesburg ,Jo'hanIsbRg
jose ,ho'ze joseph 'Jos@f joshua 'JA,Su@ journal 'JRn@l journey 'JRni juan wAn judaism 'Jude,Iz@m judy 'Judi julia 'July@ juliet 'Juli,Et july ,Ju'lY junior 'JunyR jupiter 'Jup@tR jury 'JUri
justify 'JVst@,fY kalman 'kalm@n kangaroo ,kaNgR'u kansas 'kanz@s karachi kA'rACi karaoke ,kEri'oki karate kR'Ati katherine 'kaTRIn kathleen kaT'lin kentucky k@n'tVki key ki keyboard 'ki,bOrd
kidnapped 'kId,napt kidnappers 'kId,napRz kidnapping 'kId,napIN kiev ,ki'Ev kilograms 'kIl@,gramz kilometres ,kI'lO,mVtRz kilos 'ki,loz kindergarten 'kIndR,gArt@n kindly 'kYndli klingon 'klINg@n
knowledge 'nAl@J koala ko'Al@ kobe 'kobe korea ,kO'ri@ korean ,kO'ri@n la lA label 'leb@l labor 'lebR laboratory 'labr@,tOri lagos 'legOs lamborghini ,lambR'gini laptop 'lap,tAp larry 'lEri
lasagna lA'sAny@ latest 'let@st latte 'lA,te laughter 'laftR layla 'lelA leftover 'lEf,tovR legal 'lig@l legally 'lig@li legionnaires 'liJ@,nErz legitimate l@'JIt@m@t lemonade 'lEm@'ned leopard 'lEpRd
lesbian 'lEzbi@n lettuce 'lEt@s levi 'livY lewis 'luIs liar 'lYR library 'lYbrE,ri libya 'lI,bi@ licence 'lYs@ns license 'lYs@ns lifestyle 'lYf,stYl lima 'lYm@ lincoln 'lINk@n linguistic lIN'gwIstIk
linkedin 'lINk,tIn lion 'lY@n liquor 'lIkR lisa 'lis@ lisbon 'lIzb@n listener 'lIs@nR literally 'lItR@li literary 'lItR,Eri literature 'lItR@CR lively 'lYvli livestock 'lYv,stAk local 'lok@l
locate 'lo,ket location lo'keS@n logan 'log@n loneliness 'lonlin@s longer 'lONgR longest 'lONg@st lopez 'lopEz lorenzo lR'Enzo lorry 'lOri los los lose luz loss lOs louis 'luIs louisiana lu,izi'an@
louisville 'lui,vIl lower 'loR loyalty 'lQ@lti lucas 'luk@s lucy 'lusi lullaby 'lVl@,bY luxurious l@g'ZRi@s luxury 'lVgZRi macbeth m@k'bET machinery m@'SinRi madison 'mad@s@n madly 'madli
madness 'madn@s madonna m@'dAn@ madrid m@'drId magnetic mag'nEtIk magnificent mag'nIf@s@nt mailbox 'mel,bAks maintain men'ten majesty 'maJ@sti major 'meJR makeup 'me,kVp malaysia m@'leZ@ mali 'mAli
management 'man@Jm@nt manager 'man@JR manchester 'man,CEstR mandatory 'mand@,tOri mandela ,man'dEl@ manga 'maNg@ mango 'maNgo manhattan man'hat@n manila m@'nIl@ manipulate m@'nIpy@,let
manipulative m@'nIpy@,letIv mankind 'man'kYnd manufacturing ,many@'fakCRIN manuscript 'many@,skrIpt marathon 'mEr@,TAn march mArC maria mR'i@ marie mR'i marijuana ,mEr@'wAn@ marilla mA'rIl@
marine mR'in mario 'mArio marriage 'mErIJ married 'mErid marry 'mEri marshmallows 'mArS,mEloz martinez mAr'tinEz masculine 'masky@l@n mason 'mes@n massachusetts ,mas@'Cus@ts massage m@'sAZ
matthew 'maTyu mature m@'CUr maya 'mY@ maybe 'mebi mayor 'meR mccartney m@'kArtni mcdonald m@k'dAn@ld mcgregor m@'grEgR mckenzie m@'kEnzi mckinley m@'kInli mcqueen m@'kwin meaningful 'minINf@l
meaningless 'minINl@s meantime 'min,tYm mechanic m@'kanIk media 'midi@ medication ,mEd@'keS@n meditation ,mEd@'teS@n mediterranean ,mEd@tR'eni@n medium 'midi@m megan 'meg@n melbourne 'mElbRn
melissa m@'lIs@ memorize 'mEmR,Yz memory 'mEmRi memphis 'mEmf@s mendoza mEn'doz@ menu 'mEnyu mercedes mR'sediz mercury 'mRkyRi merely 'mIrli messenger 'mEs@nJR meteor 'mitiR meter 'mitR metres 'mitRz
miami mY'ami michael 'mYk@l michelangelo ,mYk@'lanJ@,lo michelle mI'SEl michigan 'mISIg@n microphone 'mYkr@,fon microscope 'mYkr@,skop microsoft 'mY,kro'sOft microwave 'mYkr@,wev midday 'mId,de
milan m@'lAn military 'mIl@,tEri milwaukee mIl'wOki minecraft 'mYn,kraft minister 'mIn@stR minneapolis ,mIni'ap@lIs minnesota ,mInI'sot@ minor 'mYnR minute 'mIn@t mira 'mIr@ miracle 'mIr@k@l
miroslav 'mIr@slAv mischievous 'mIsC@v@s miserable 'mIzR@b@l misfortune mI'sfOrC@n misleading mI'slidIN misprint 'mI'sprInt missiles 'mIs@lz mississippi ,mIsI'sIpi missouri m@'zUri
misunderstanding ,mIs@ndR'standIN misunderstood ,mIs@ndR'stUd mobile 'mob@l mocha 'mok@ model 'mAd@l moderately 'mAdR@tli module 'mAJul molecule 'mAl@,kyul moment 'mom@nt momentum mo'mEnt@m
monday 'mVndi money 'mVni mongolia mAN'goli@ monk mVNk monkey 'mVNki montana mAn'tan@ month mVnT montreal ,mVntri'Ol monument 'mAnyum@nt morales mO'ralEs moroccan mR'Ak@n morocco mR'Ako moron 'mO,rAn
morris 'mOr@s mortgage 'mOrg@J moses 'moz@s mosquito m@'skito mosquitoes m@'skitoz mostly 'mostli motel mo'tEl motion 'moS@n motivated 'mot@,vet@d motivation ,mot@'veS@n motive 'motIv motor 'motR
motorbike 'motR,bYk motorcycle 'motR,sYk@l mountainous 'mWnt@n@s moustache 'mV,staS mouths mWDz move muv movie 'muvi mozart 'mozArt mt mWnt muhammad mU'hAm@d multiple 'mVlt@p@l munich 'myunIk
muscle 'mVs@l muscular 'mVsky@lR museum myu'zi@m muslim 'mVzl@m mustache 'mV,staS mustn't 'mVs@nt mutually 'myuCu@li myers 'mYRz nachos 'nA,Coz nairobi ,nY'robi naive ,nY'iv naked 'nek@d naomi ne'omi
napoleon n@'poli@n narrative 'nar@tIv nasal 'nez@l nathan 'neT@n national 'naS@n@l nationality ,naS@'nal@ti natural 'naCR@l naturally 'naCR@li nature 'neCR nauseous 'nOS@s nazi 'nAtsi nearby 'nIr'bY
nearly 'nIrli necessarily ,nEs@'sEr@li necessary 'nEs@,sEri negative 'nEg@tIv neglect n@'glEkt negotiate n@'goSi,et negotiations n@,goSi'eS@nz neighborhood 'nebR,hUd neighboring 'nebRIN neighbour 'nebR
neighbourhood 'nebR,hUd nepal n@'pOl neural 'nUr@l neutral 'nutr@l neutron 'nu,trAn nevada n@'vAd@ newspaper 'nuz,pepR nguyen nu'yEn nicholas 'nIk@l@s nicole nI'kol nietzsche 'niCi nigeria nY'JIri@
nightmare 'nYt,mEr nike 'nYki nikon 'nY,kAn nineteen 'nYn'tin nissan 'nisAn noah 'no@ nobel no'bEl nobody 'no,bA,di nonsense 'nAnsEns norris 'nOrIs northern 'nOrDRn norwegian ,nOr'wiJ@n
notebook 'not,bUk noted 'not@d nothing 'nVTIN notice 'not@s notified 'not@,fYd notify 'not@,fY notion 'noS@n notorious no'tOri@s novel 'nAv@l november no'vEmbR nowadays 'nW@,dez nowhere 'no,wEr
nuclear 'nukliR nucleus 'nukli@s nurses 'nRs@z nursing 'nRsIN nvidia 'En'vIdi@ obama ,o'bAm@ obedient o'bidi@nt obey o'be obnoxious Ab'nAkS@s oboe 'obo observant @b'zRv@nt observation ,AbzR'veS@n
observe @b'zRv obsessed @b'sEst obstacle 'Abst@k@l obstinate 'Abst@n@t obtain @b'ten obviously 'Abvi@sli occasion @'keZ@n occasionally @'keZ@n@li occupation ,Aky@'peS@n occupied 'Aky@,pYd occur @'kR
ocean 'oS@n octave 'AktIv october Ak'tobR octopus 'Akt@,pUs odor 'odR offend @'fEnd offense @'fEns offer 'OfR officer 'Of@sR ohio o'hYo oklahoma ,okl@'hom@ oliver 'Al@vR olivia o'lIvi@ olympic o'lImpIk
omelet 'Aml@t ongoing 'An,goIN onion 'Vny@n online 'On,lYn ontario An'tErio onto 'Antu opening 'op@nIN opera 'Apr@ operator 'ApR,etR opponent @'pon@nt opportunity ,ApR'tun@ti oppose @'poz
opposite 'Ap@z@t optimism 'Apt@,mIz@m oracle 'Or@k@l orange 'Or@nJ orchestra 'Ork@str@ ordinary 'Ord@,nEri organism 'Org@,nIz@m origami ,Ori'gA,mi original R'IJ@n@l originally R'IJ@n@li ortiz ,Or'tiz
osaka o'sAk@ oslo 'Azlo other 'VDR otherwise 'VDR,wYz ottawa 'At@,wA our 'WR outdoors 'Wt'dOrz outside 'Wt'sYd outstanding ,Wt'standIN oven 'Vv@n overhead 'ovR'hEd overheard 'ovR'hRd
overlooked 'ovR,lUkt overnight 'ovR'nYt overseas 'ovR'siz overslept ,ovR'slEpt overtone 'ovR,ton overweight ,ovR'wet overwhelmed ,ovR'wElmd overwhelming ,ovR'wElmIN owed od owl Wl own on oxford 'AksfRd
ozone 'o,zon pajamas p@'JAm@z pakistan 'pakI,stan palate 'pal@t palestine 'pal@,stYn panasonic ,pan@'sAnIk pandemic pan'dEmIk papaya p@'pY@ paperwork 'pepR,wRk parade pR'ed paradise 'pEr@,dYs
paragraph 'par@,graf parallel 'pEr@,lEl paralyzed 'pEr@,lYzd paranoid 'pEr@,nQd paris 'pErIs parliament 'pArl@m@nt parole pR'ol parrot 'pEr@t participants pAr'tIs@p@nts participate pAr'tIs@,pet
particles 'pArt@k@lz particular pR'tIky@lR passenger 'pas@nJR passionate 'paS@n@t pasta 'pAst@ pastry 'pestri patel p@'tEl patiently 'peS@ntli patio 'pati,o pavarotti ,pavR'Ati paycheck 'pe,CEk
peacock 'pi,kAk peculiar p@'kyulyR penalty 'pEn@lti penelope p@'nEl@pi penguin 'pENgw@n penis 'pinIs pennsylvania ,pEns@l'veny@ perez 'pErEz perfectly 'pRf@ktli perhaps pR'haps period 'pIri@d
perish 'pErIS permanently 'pRm@n@ntli persian 'pRZ@n personally 'pRs@n@li persuade pR'swed persuasive pR'swesIv pessimistic ,pEs@'mIstIk peter 'pitR petrol 'pEtrol pharaoh 'fEro phase fez
phenomenon f@'nAm@,nAn philippines 'fIl@,pinz philosopher f@'lAs@fR philosophy f@'lAs@fi phoenix 'finIks phoneme 'fonim photograph 'fot@,graf photographer f@'tAgr@fR photos 'fo,toz physical 'fIzIk@l
physically 'fIzIk@li physician f@'zIS@n physicist 'fIzIsIst piano pi'ano picasso pI'kAso pilot 'pYl@t pineapple 'pY,nap@l pinocchio pI'nokio pint pYnt pinterest 'pIntr@st pirate 'pYr@t
pittsburgh 'pItsbRg pizza 'pits@ pizzeria ,pitsR'i@ plague pleg plato 'pleto pleaded 'plidId pleasant 'plEz@nt plosive 'plosIv plumber 'plVmR plural 'plUr@l pm 'pi'Em pneumonia nu'mony@
podcast 'pOd,kast poem 'po@m poet 'po@t poetry 'po@tri pokemon 'pokem@n poland 'pol@nd polar 'polR police p@'lis policeman p@'lism@n policemen p@'lismIn policy 'pAl@si polite p@'lYt
politically p@'lItIk@li politics 'pAl@,tIks polluted p@'lutId poor pur popular 'pApy@lR popularity ,pApy@'lEr@ti populated 'pApy@,letId population ,pApy@'leS@n porch pOrC porcupine 'pOrky@,pYn
porsche 'pOrS@ portrait 'pOrtr@t portugal 'pOrC@g@l portuguese 'pOrC@,giz possess p@'zEs possession p@'zES@n postcard 'post,kArd poster 'postR postpone post'pon potato p@'te,to potatoes p@'tetoz
poured pOrd pouring 'pOrIN practically 'praktIkli practise 'praktIs prada 'prAd@ prague prAg precise prI'sYs pregnancy 'prEgn@nsi pregnant 'prEgn@nt prejudice 'prEJ@dIs preparation ,prEpR'eS@n
prepare pri'pEr prescribed pri'skrYbd presence 'prEz@ns present 'prEz@nt presentation ,prEz@n'teS@n presented pri'zEntId presidential ,prEz@'dEnS@l pressure 'prESR pretend pri'tEnd pretty 'prIti
previous 'privi@s primarily prY'mEr@li primary 'prY,mEri princess 'prInsEs principle 'prIns@p@l prior 'prYR prioritize prY'Or@,tYz priority prY'Or@ti prisoner 'prIz@nR privacy 'prYv@si private 'prYv@t
privilege 'prIvl@J probably 'prAb@,bli problem 'prAbl@m procedure pr@'siJR process 'prA,sEs product 'prAd@kt productivity ,prod@k'tIv@ti profile 'pro,fYl profitable 'prAf@t@b@l profound pro'fWnd
program 'pro,gram programme 'pro,gram progress 'prA,grEs progressing pr@'grEsIN prohibited pro'hIb@t@d promise 'prAm@s promoted pr@'motId promoting pr@'motIN promotion pr@'moS@n pronouns 'pronWnz
pronunciation pro,nVnsi'eS@n proofread 'pru,frid propaganda ,prAp@'gand@ proper 'prApR property 'prApRti proposal pr@'poz@l prosperity prA'spEr@ti protein 'pro,tin protesters 'pro,tEstRz
proton 'pro,tAn prove pruv proverb 'prAvRb provided pr@'vYdId providing pr@'vYdIN province 'prAv@ns provoked pr@'vokt psychiatric ,sYki'atrIk psychiatrist s@'kY@tr@st psychic 'sYkIk
psychological ,sYk@'lAJIk@l psychologist sY'kAl@J@st psychology sY'kAl@Ji publicly 'pVblIkli puccini pu'Cini pudding 'pUdIN punctual 'pVNkCu@l punctuation ,pVNkCu'eS@n punish 'pVnIS purchase 'pRC@s
purpose 'pRp@s pursue pR'su pursuit pR'sut pusan 'pusAn putin 'putIn python 'pYTAn qualified 'kwAl@,fYd quarantine 'kwOr@n,tin quarrel 'kwOr@l queue kyu rachel 'reC@l racism 're,sIz@m racist 'resIst
radar 're,dAr radiation ,redi'eS@n radio 'redi,o ramirez r@'mIrEz ramos 'rAmos ranger 'renJR rapidly 'rap@dli raspberry 'raz,bEri rational 'raS@n@l ravenswood 'rev@nz,wUd ravioli ,ravi'oli react ri'akt
reaction ri'akS@n realise 'ri@,lYz realistic ,ri@'lIstIk reality ,ri'al@,ti realize 'ri@,lYz reasonable 'riz@n@b@l rebuild ri'bIld recalled rI'kOld receipt rI'sit recent 'ris@nt recipe 'rEs@pi
recognition ,rEk@g'nIS@n recommend ,rEk@'mEnd recommendation ,rEk@m@n'deS@n reconsider ,rik@n'sIdR recover rI'kVvR recycled ri'sYk@ld referee ,rEfR'i refreshed ri'frESt refrigerator r@'frIJR,etR
refuge 'rEfyuJ refugee 'rEfyuJi regained ri'gend regard rI'gArd regime r@'Zim region 'riJ@n register 'rEJIstR registration ,rEJI'streS@n regret r@'grEt regular 'rEgy@lR regulations ,rEgy@'leS@nz
relation ri'leS@n relative 'rEl@tIv release ri'lis relevant 'rEl@v@nt religion rI'lIJ@n religions ri'lIJ@nz religious rI'lIJ@s rely rI'lY remarried ri'mErid remind ri'mYnd remove ri'muv
renaissance ,rEn@'sAns rendezvous 'rAndI,vu renew rI'nu renewable ri'nu@b@l repainted ri'pentId repay ri'pe replace ,ri'ples replacement rI'plesm@nt replay ri'ple reply rI'plY represent ,rEprI'zEnt
representative ,rEpr@'zEnt@tIv republic ri'pVbl@k reputation ,rEpy@'teS@n required ri'kwYRd requirements rI'kwYrm@nts requires ri'kwYRz rescue 'rEskyu research ri'sRC researcher 'risRCR
reservation ,rEzR'veS@n resignation ,rEz@g'neS@n resolution ,rEz@'luS@n resolve ri'zAlv resource 'risOrs resourceful ri'sOrsf@l responsibility ri,spAns@'bIl@ti responsible ri'spAns@b@l
restaurant 'rEstR,Ant restrain ri'stren restricted ri'strIkt@d restrictions ri'strIkS@nz resumed rI'zumd retake 'ri'tek retire rI'tYr retirement ri'tYRm@nt reunion ri'uny@n reveal rI'vil
revenge ri'vEnJ revenue 'rEv@,nu review ,ri'vyu revolution ,rEv@'luS@n revolutionary ,rEv@'luS@,nEri reward rI'wOrd rewind 'riwYnd rewrite ri'rYt reyes 'reIs rhinoceros rY'nAsR@s richardson 'rICRds@n
ridiculous rI'dIky@l@s rihanna ,ri'hAn@ rima 'rim@ ringing 'rININ rio 'rio rival 'rYv@l river 'rIvR rivera rI'vEr@ robinson 'rAb@ns@n rodrigo r@'drigo rodriguez rA'drigEz roger 'rAJR rolex 'rolEks
rolled rold roller 'rolR rolling 'rolIN romance ro'mans romania ro'meni@ romanian ro'meni@n romantic ro'mantIk romeo 'romi,o ronald 'rAn@ld rough rVf routine ru'tin ruby 'rubi ruin 'ru@n ruiz ru'iz
rumour 'rumR rural 'rUr@l rustling 'rVslIN ruth ruT ryan 'rY@n sacred 'sekr@d sacrifice 'sakr@,fYs safari s@'fAri safety 'sefti sahara s@'hEr@ salas 'sAlAz salesman 'selzm@n salmon 'sam@n salon s@'lAn
salsa 'sOls@ sanchez 'sanCEz sanctions 'saNkS@nz santiago ,santi'Ago sara 'sEr@ sarah 'sEr@ sarcastic sAr'kastIk satan 'set@n satisfactory ,sat@'sfaktri satisfied 'sat@,sfYd satisfy 'sat@,sfY
sato 'sAto saturday 'satRdi sausage 'sOs@J savannah s@'van@ scarce skErs scenario sI'nErio scenery 'sinRi schedule 'skEJUl scholarship 'skAlR,SIp schubert 'SubRt schwa SwA scientific ,sY@n'tIfIk
scientist 'sY@ntIst scissors 'sIzRz scorpion 'skOrpi@n screwdriver 'skru,drYvR sean SOn search sRC seasick 'si,sIk seaside 'si,sYd season 'siz@n seatbelt 'sit,bElt seattle si'at@l sebastian s@'basC@n
secluded sI'kludId secondary 'sEk@n,dEri secret 'sikr@t secretary 'sEkr@,tEri secretive 'sikr@tIv secular 'sEky@lR secure sI'kyUr seemingly 'simINli selected s@'lEktId senate 'sEn@t senior 'sinyR
sensation sEn'seS@n sensed sEnst senses 'sEnsIz seoul sol separately 'sEpR@tli separation ,sEpR'eS@n september sEp'tEmbR series 'sIriz seriously 'sIri@sli settlement 'sEt@lm@nt seventeen 'sEv@n'tin
several 'sEvr@l severe s@'vIr sew so sexual 'sEkSu@l sexually 'sEkSu@li shakespeare 'Sek,spir shall Sal shalt Salt shampoo Sam'pu shanghai 'SaN'hY sharon 'Sar@n sheer SIr sheets Sits shepherd 'SEpRd
sherlock 'SR,lAk shiny 'SYni shivering 'SIvRIN shoe Su shoelaces 'Su,les@z shoulder 'SoldR shoved SVvd shovel 'SVv@l siberia sY'bIri@ sibling 'sIblIN sidewalk 'sY,dwOk signal 'sIgn@l signature 'sIgn@CR
significance s@g'nIfIk@ns significant s@g'nIfIk@nt silence 'sYl@ns simon 'sYm@n simulate 'sImy@,let simulation ,sImy@'leS@n sincere sIn'sIr sinus 'sYn@s sinusoid 'sYn@,sQd sizes 'sYz@z skier skYr
skiing 'skiIN skura 'skUrA slavery 'slevRi slavic 'slAvIk slovak 'slovak slower 'sloR smooth smuD snapchat 'snap,Cat snowman 'sno,man soccer 'sAkR social 'soS@l socially 'soS@li society s@'sY@ti
socrates 'sAkr@,tiz sofa 'sof@ software 'sOf,twEr solar 'solR soldier 'solJR solely 'so@li solitary 'sAl@,tEri solo 'so,lo somebody 'sVm,bAdi someplace 'sVm,ples something 'sVmTIN somewhat 'sVm'wVt
son sVn songwriter 'sON,rYtR sony 'soni sophia so'fi@ soprano s@'prAno soul sol south sWT southeast ,sW'Tist southern 'sVDRn souvenir ,suv@'nIr soviet 'sovi@t spa spA spacecraft 'spe,skraft
spaceship 'spes,SIp spaghetti sp@'gEti sparrow 'spEro specialty 'spES@lti species 'spiSiz specifically sp@'sIfIkli spectacular spEk'taky@lR spectators 'spEktetRz speechless 'spiCl@s spicy 'spYsi
spirit 'spIr@t spiritual 'spIrI,Cu@l sponge spVnJ spontaneous spAn'teni@s spotify 'spOt@,fY squirrel 'skwR@l st strit stadium 'stedi@m stared stErd staring 'stErIN statue 'sta,Cu steak stek
stepfather 'stEp,fADR stephen 'stiv@n stereo 'stEri,o steven 'stiv@n stew stu stewart 'stuRt stockholm 'stAk,holm stolen 'stol@n stomach 'stVm@k stranger 'strenJR strategic str@'tiJIk
strawberries 'strO,bEriz strawberry 'strO,bEri strongest 'strONg@st strongly 'strONli stubborn 'stVbRn studio 'studi,o subaru 'subRu submarine 'sVbmR,in subscribed s@b'skrYbd substance 'sVbst@ns
subtitles 'sVb,tYt@lz suburb 'sVbRb subway 'sVb,we succeed s@k'sid success s@k'sEs suddenly 'sVd@nli sue su sugar 'SUgR suggest s@'JEst suggestion s@'JEsC@n suicide 'su@,sYd sunglasses 'sVn,glasIz
sunset 'sVn,sEt sunshine 'sVn,SYn superior su'pIriR supermarket 'supR,mArkIt supervisor 'supR,vYzR supplies s@'plYz supply s@'plY support s@'pOrt suppose s@'poz supposedly s@'poz@dli suppress s@'prEs
surface 'sRf@s surname 'sR,nem surprisingly sR'prYzINli surrender sR'EndR surrounded sR'WndId surrounding sR'WndIN surveillance sR'vel@ns survey sR've survive sR'vYv susan 'suz@n sushi 'suSi
suspect s@'spEkt suspended s@'spEndId swamp swAmp sweat swEt sweden 'swid@n swedish 'swidIS switzerland 'swItsRl@nd swollen 'swol@n sword sOrd sworn swOrn synthesis 'sInT@s@s tablecloth 'teb@l,klOT
tablet 'tabl@t taco 'tAko taekwondo tY'kwAndo tagalog 'tag@,lAg taipei 'tY,pe taiwan 'tY'wAn taken 'tek@n taking 'tekIN talkative 'tOk@tIv taller 'tOlR tallest 'tOlIst tanaka tA'nAk@ target 'tArg@t
tasted 'testId tasty 'testi tatar ,tA'tAr tattoo ,ta'tu tease tiz tech tEk technical 'tEknIk@l technician tEk'nIS@n technique tEk'nik technological ,tEkn@'lAJIk@l technology tEk'nAl@Ji teenage 'ti,neJ
tehran ,te'rAn telegram 'tEl@,gram telephoned 'tEl@,fond telescope 'tEl@,skop television 'tEl@,vIZ@n temperature 'tEmpr@CR temporarily ,tEmpR'Er@li temporary 'tEmpR,Eri temptation tEm'teS@n
tendency 'tEnd@nsi tennessee ,tEn@'si tennis 'tEn@s tequila t@'kil@ teresa tR'is@ terrific tR'IfIk terrified 'tEr@,fYd terrifying 'tEr@,fYIN territory 'tErI,tOri terrorism 'tErR,Iz@m terrorist 'tErRIst
testify 'tEst@,fY testimony 'tEst@,moni texas 'tEks@s th 'ti'eC thai tY thailand 'tY,land than Dan thanksgiving ,TaNks'gIvIN theater 'Ti@tR theatre 'Ti@tR their DEr theory 'TIri therapy 'TEr@pi
there'll 'DEr@l therefore 'DEr,fOr theresa tR'is@ thesis 'Tis@s they're DEr thirteen 'TR'tin thomas 'tAm@s thompson 'tAmps@n thoroughly 'TRoli thou DW though Do threat TrEt threatened 'TrEt@nd
threatening 'TrEt@nIN throughout Tru'Wt thursday 'TRz,de thus DVs thy DY tibet t@'bEt ticklish 'tIk@lIS tidy 'tYdi tiger 'tYgR tina 'tin@ tiny 'tYni tiring 'tYrIN titanic tY'tanIk tobacco t@'ba,ko
tofu 'tofu together t@'gEDR tokyo 'toki,o tomato t@'me,to tomatoes t@'metoz tomb tum ton tVn tony 'toni torch tOrC torment 'tOr,mEnt tornado tOr'ne,do torres 'tO,rEz tortoise 'tOrt@s toshiba to'Sib@
totally 'tot@li touch tVC tough tVf tour tUr tournament 'tUrn@m@nt toward t@'wOrd toyota to'yot@ trachea 'treki@ traditionally tr@'dIS@n@li transfer tran'sfR transform tran'sfOrm
transgender 'tranz'JEndR transition tran'zIS@n translate tranz'let translation tranz'leS@n transmitted tran'smItId transparent tran'spEr@nt transport tran'spOrt transportation ,transpR'teS@n
triangle 'trY,aNg@l triumph 'trY@mf trojan 'troJ@n trombone trAm'bon trophy 'trofi truly 'truli trustworthy 'trVs,twRDi truth truT tsunami tsu'nAmi tucson 'tu,sAn tuesday 'tuzdi tunisia ,tu'niZ@
turing 'tUrIN twentieth 'twEnti@T typhoon ,tY'fun typically 'tIpIkli typing 'tYpIN tyre tYr tyres 'tYRz ugh Vg ukraine yu'kren ukrainian yu'kreni@n ukulele ,yuk@'leli ultimate 'Vlt@m@t
umbrella @m'brEl@ unable @'neb@l unacceptable ,Vnak'sEpt@b@l unafraid ,Vn@'fred unaware ,Vn@'wEr unbearable @n'bEr@b@l unbiased ,Vn'bY@st uncertainty @n'sRt@nti uncle 'VNk@l unclear @n'klIr
uncomfortable @n'kVmfRt@b@l unconscious ,Vn'kAnS@s unconvinced ,Vnk@n'vInst undecided ,VndI'sYdId underestimate 'VndR'Est@,met undergo ,VndR'go underground 'VndR,grWnd underneath ,VndR'niT
understand ,VndR'stand understood ,VndR'stUd underwater 'VndR,wOtR underwear 'VndR,wEr undone @n'dVn undressed @n'drEst uneasy @'nizi unemployed ,VnEm'plQd unemployment ,VnIm'plQm@nt
unexpected ,VnIk'spEktId unfamiliar ,Vnf@'mIlyR unforgettable ,VnfR'gEt@b@l unfortunate @n'fOrC@n@t unfriendly @n'frEndli unicorn 'yunI,kOrn uniform 'yun@,fOrm unimpressed ,VnIm'prEst unite 'yu,nYt
united yu'nYtId unity 'yun@ti universal ,yun@'vRs@l universe 'yun@,vRs unknown @n'non unless @n'lEs unlock @n'lAk unmarried @n'mErid unnatural @n'naCR@l unnecessary @n'nEs@,sEri unpleasant @n'plEz@nt
unpopular ,Vn'pApy@lR unprecedented @n'prEsI,dEntId unreasonable @n'rizn@b@l unstable @n'steb@l unto 'Vntu unusual @n'yu,Zu@l unusually @n'yu,Zu@li unwilling @n'wIlIN upgrade @p'gred upon @'pAn
upset @p'sEt upside 'Vp'sYd upstairs @p'stErz uranus 'yur@n@s urgently 'RJ@ntli urine 'yR@n usage 'yus@J used yuzd useful 'yusf@l useless 'yusl@s using 'yuzIN usual 'yuZ@w@l usually 'yuZ@w@li
utah 'yu,tO vacant 'vek@nt vacation ve'keS@n vaccine ,vak'sin vacuum 'vakyum vague veg valuable 'valy@b@l value 'valyu vampire 'vampYr vancouver van'kuvR vanessa v@'nEs@ vanilla v@'nIl@ variety vR'Y@ti
vegas 'veg@s vegetable 'vEJt@b@l vegetarian ,vEJ@'tE,ri@n vehicle 'vihIk@l venezuela ,vEnIz'wel@ venus 'vin@s verdi 'vErdi verify 'vEr@,fY vermont vR'mAnt verses 'vRs@z veterinarian ,vEtr@'nEri@n
vibrant 'vYbr@nt vibrato vi'brAto victory 'vIktRi video 'vIdio vienna vi'En@ vietnam vi,Et'nAm vietnamese vi,EtnA'mis villagers 'vIlIJRz violently 'vY@l@ntli violin vY@'lIn viral 'vYr@l
virginia vR'JIny@ virtue 'vRCu virus 'vYr@s visa 'viz@ visual 'vIZ@w@l vital 'vYt@l vitamin 'vYt@m@n vladimir v'lad@mIr vocabulary vo'kaby@,lEri volcanic vAl'kanIk volcano vAl'keno
volkswagen 'volk,swag@n volleyball 'vAli,bOl volume 'vAlyum volvo 'volvo vomit 'vAm@t voyage 'vQ@J vulnerable 'vVlnR@b@l walid wA'lid walmart 'wOl,mArt wanna 'wAn@ warehouse 'wEr,hWs warrant 'wOr@nt
warrior 'wOriR washes 'wASIz washington 'wASINt@n wasted 'westId wasting 'westIN watermelon 'wOtR,mEl@n watson 'wAts@n waveform 'wev,fOrm wavelength 'wev,lENT weapon 'wEp@n wearing 'wErIN
wednesday 'wEnzdi weekends 'wi,kEndz weird wIrd welfare 'wEl,fEr wellington 'wElINt@n whatever ,wV'tEvR whatsapp ,wVt'sAp whatsoever ,wVtso'EvR wheelchair 'wil,CEr whenever wE'nEvR whereas wE'raz
wherever wE'rEvR whilst wYlst whistling 'wIslIN whoever hu'EvR whom hum whose huz wicked 'wIk@d widespread 'wYd'sprEd wikipedia 'wIki,pi,di@ wildlife 'wYld,lYf william 'wIly@m willingly 'wIlINli
wireless 'wYrlIs wisdom 'wIzd@m withdraw wID'drO withdrew wIT'dru within wI'DIn without wI'TWt wolf wUlf wolves wUlvz woman 'wUm@n women 'wIm@n wool wUl workplace 'wRk,ples workshop 'wRk,SAp
worldwide 'wRl'dwYd worn wOrn worried 'wRid worry 'wRi worthwhile 'wR'TwYl worthy 'wRDi wyatt 'wY@t wyoming ,wY'omIN yacht yAt yahoo 'yA,hu yamada y@'mAd@ ye yi yeah ya yoga 'yog@ yogurt 'yogRt
young yVN younger 'yVNgR youngest 'yVNg@st yourself yR'sElf yourselves yUr'sElvz youtube 'yut,yub yuri 'yUri zachary 'zakRi zionism 'zY@,nIz@m zionist 'zY@nIst zodiac 'zodi,ak zoe 'zoi zucchini zu'kini
zurich 'zUrIk
`;
