// 철자 규칙이 틀리게 읽는 흔한 영어 낱말의 발음(낱말 8500개 가운데 2350개). scripts/enwords.ts가 만든 파일이라 손으로 고치지 않는다.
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
aaron 'Er@n abraham 'ebr@,ham abroad @'brOd absence 'abs@ns absent 'abs@nt absolutely ,abs@'lutli absorb @b'zOrb absorbed @b'zOrbd abstract ab'strakt abusive @'byusIv abyss @'bIs access 'ak,sEs
accessible ak'sEs@b@l accompanied @'kVmp@nid accompany @'kVmp@ni accurate 'akyR@t ache ek achieve @'Civ acid 'as@d acknowledge ak'nAlIJ acquainted @'kwentId acquire @'kwYR acquired @'kwYRd
acquitted @'kwItId active 'aktIv activities ak'tIv@tiz activity ak'tIv@ti actual 'akC@w@l actually 'ak,Cu@li adam 'ad@m address 'a,drEs addressed @'drEst admire ad'mYr admired @d'mYRd adriano Adri'Ano
advantage ad'vantIJ adventures ad'vEnCRz adventurous ad'vEnCR@s advice ad'vYs afar @'fAr afghanistan af'gan@,stan africa 'afr@kA african 'afr@k@n afterwards 'aftRwRdz agency 'eJ@nsi agent 'eJ@nt
aggressive @'grEsIv agricultural ,agr@'kVlCR@l agriculture 'agrI,kVlCR ahead @'hEd aircraft 'Er,kraft aisle Yl albania al'beni@ alcohol 'alk@,hAl alex 'al@ks alexander ,al@g'zandR algeria al'JIri@
algerian al'JIri@n algiers al'JIrz ali 'Ali alibi 'al@,bY alien 'eli@n alive @'lYv allah 'Al@ allies 'alYz allow @'lW allowance @'lW@ns allowed @'lWd ally 'alY almost 'Ol,most alongside @'lON'sYd
alphabet 'alf@,bEt already Ol'rEdi alright ,Ol'rYt also 'Olso alternative Ol'tRn@tIv although ,Ol'Do altitude 'alt@,tud altogether ,Olt@'gEDR amateur 'am@,tR amazed @'mezd amazon 'am@,zAn
ambassador am'bas@dR ambidextrous ,amb@'dEkstr@s ambiguous am'bIgyu@s ambition am'bIS@n ambitious am'bIS@s ambulance 'amby@l@ns amelia @'mily@ america @'mEr@k@ american @'mEr@k@n among @'mVN
amongst @'mVNst amputated 'ampy@,tetId amsterdam 'amstR,dam analysis @'nal@s@s analyzed 'an@,lYzd ancestors 'an,sEstRz ancestry 'ansEstri ancient 'enC@nt anderson 'andRs@n angel 'enJ@l angeles 'anJ@lIs
anger 'aNgR animal 'an@m@l animals 'an@m@lz anime ,anI'me anna 'an@ answer 'ansR antarctica ,an'tArktIk@ anti 'an,ti antibiotics ,antibY'AtIks anticipate an'tIs@,pet anticipated an'tIs@,petId
antique an'tik antonio an'to,nio anxiety aN'zY@ti anxious 'aNkS@s anybody 'Enib@di anymore ,Eni'mOr anything 'Eni,TIN apparent @'pEr@nt appeal @'pil appear @'pIr applauded @'plOdId applause @'plOz
apply @'plY appreciate @'priSi,et appreciation @,priSi'eS@n approach @'proC appropriate @'propri@t approve @'pruv approximately @'prAks@m@tli april 'epr@l arab 'ar@b arabia @'rebi@ arabic 'ar@bIk
architect 'Ark@,tEkt architecture 'Ark@,tEkCR area 'Eri@ argentina ,ArJ@n'tin@ argue 'Argyu arguing 'ArgyuIN argument 'Argy@m@nt arise R'Yz arizona ,ErI'zon@ armchair 'Arm,CEr armenian Ar'mini@n
aroma R'om@ arose R'oz around R'Wnd arrange R'enJ arranged R'enJd arrest R'Est arrested R'EstId arrive R'Yv arrived R'Yvd arrogance 'Er@g@ns arrogant 'Er@g@nt article 'Art@k@l artist 'Art@st
artistic Ar'tIstIk ashamed @'Semd ashore @'SOr asia 'eZ@ asian 'eZ@n aspect 'a,spEkt aspirin 'asprIn ass as assist @'sIst associate @'sosi@t associated @'sosi,etId association @,sosi'eS@n
assumed @'sumd assuming @'sumIN assure @'SUr assured @'SUrd asteroid 'astR,Qd asthma 'azm@ astronomers @'strAn@mRz asylum @'sYl@m atheist 'eTi@st athletic aT'lEtIk atlas 'atl@s atmosphere 'atm@,sfIr
attorney @'tRni attract @'trakt attracted @'traktId audience 'Adi@ns audio 'Adi,o australia O'strely@ australian O'strely@n authority @'TOr@ti automatically ,Ot@'matIkli automobile 'Ot@mo,bil
average 'avRIJ avid 'av@d awaiting @'wetIN awake @'wek award @'wOrd aware @'wEr awesome 'As@m awfully 'Afli awoke @'wok azerbaijan ,AzRbY'JAn babysit 'bebisIt backpack 'bak,pak backyard 'ba,kyArd
bacon 'bek@n bacteria bak'tIri@ badminton 'bad,mInt@n bakery 'bekRi ballet ba'le bamboo bam'bu banana b@'nan@ banged baNd banging 'baNIN bangladesh 'baNl@,dES bankruptcy 'baNkr@psi banquet 'baNkw@t
barbecue 'bArbI,kyu barefoot 'bEr,fUt bargain 'bArg@n bartender 'bAr,tEndR baseball 'bes'bOl basic 'besIk basis 'bes@s basketball 'bask@t,bOl bathed beDd bathing 'beDIN beard bIrd bearing 'bErIN
beautifully 'byut@fli become bI'kVm bedtime 'bEd,tYm beforehand bI'fOr,hand began bI'gan begin bI'gIn beginning bI'gInIN behavior bI'hevyR behaviour bI'hevyR beijing ,be'ZIN beings 'biINz
belgium 'bElJ@m belonged bI'lONd belongings bI'lONINz beloved bI'lVvd beneath bI'niT beneficial ,bEn@'fIS@l benefit 'bEn@fIt benefits 'bEn@fIts berlin bR'lIn beside bI'sYd beyond bI'And biased 'bY@st
bible 'bYb@l bicycle 'bYsIk@l biden 'bYd@n bilingual bY'lINgw@l binary 'bYnRi binoculars b@'nAky@lRz biscuits 'bIsk@ts bizarre b@'zAr blida 'blYd@ blood blVd bodyguard 'bAdi,gArd bookshop 'bUk,SAp
boris 'bOrIs both boT bother 'bADR bouquet bu'ke bowling 'bolIN boyfriend 'bQ,frEnd bra brA bracelet 'bresl@t brains brenz brazil br@'zIl brazilian br@'zIly@n break brek breakfast 'brEkf@st
breast brEst breathed briDd breathing 'briDIN brethren 'brEDr@n brilliant 'brIly@nt bringing 'brININ broad brOd broadcast 'brOd,kast browser 'brWzR buddha 'bud@ buddhism 'budIz@m buddhist 'bud@st
budget 'bVJIt bullet 'bUl@t bullied 'bUlid bullseye 'bulzY bullshit 'bUl,SIt bully 'bUli bullying 'bUliIN burger 'bRgR buried 'bErid bury 'bEri buses 'bVsIz business 'bIzn@s businessman 'bIzn@,sman
busy 'bIzi butcher 'bUCR butterfly 'bVtR,flY button 'bVt@n buttons 'bVt@nz caesar 'sizR cafe k@'fe cairo 'kYro calculate 'kalky@,let calculator 'kalky@,letR calendar 'kal@ndR california ,kal@'fOrny@
calories 'kalRiz campaign kam'pen campfire 'kamp,fYR can't kant canaan 'ken@n canadian k@'nedi@n cannot 'kanAt canoe k@'nu canteen kan'tin capable 'kep@b@l capitalism 'kapIt@,lIz@m
capitalist 'kap@t@lIst career kR'Ir carefully 'kErf@li carelessness 'kErl@sn@s caribbean kR'Ibi@n carlos 'kArlos carpenter 'kArp@ntR carriage 'karIJ cartoon kAr'tun cashier ka'SIr casino k@'sino
casual 'kaZ@w@l category 'kat@,gOri cathedral k@'Tidr@l catholic 'kaTlIk celebration ,sEl@'breS@n cello 'CElo celsius 'sElsi@s cement s@'mEnt cemetery 'sEm@,tEri centimeters 'sEnt@,mitRz
central 'sEntr@l centre 'sEntR century 'sEnCRi cereal 'sIri@l ceremony 'sEr@,moni certainly 'sRt@nli certificate sR'tIfIk@t chamber 'CembR champagne Sam'pen champion 'Campi@n chaos 'keAs
character 'kErIktR characteristic ,kEr@ktR'IstIk charismatic kErIz'matIk charity 'CErIti chauffeur So'fR chemistry 'kEm@stri chicago S@'kA,go childhood 'CYld,hUd chile 'CIli chilly 'CIli china 'CYn@
chinese CY'niz chloe 'kloi chocolate 'COkl@t choir 'kwYR choose Cuz chris krIs christ krYst christian 'krIsC@n christianity ,krIsCi'anIti church CRC cigar sI'gAr cigarette ,sIgR'Et
circumstances 'sRk@m,stans@z citizen 'sIt@z@n civilians s@'vIly@nz clarify 'klEr@,fY clarinet ,klEr@'nEt classified 'klas@,fYd claus klOz claustrophobic ,klOstr@'fobIk clearly 'klIrli client 'klY@nt
climate 'klYm@t climb klYm climbed klYmd closely 'klosli closest 'klos@st clothing 'kloDIN clumsy 'klVmzi coca 'kok@ cocaine ko'ken coconut 'kok@,nVt coffee 'kAfi coincidence ko'InsId@ns cola 'kol@
collapse k@'laps collapsed k@'lapst collect k@'lEkt college 'kAlIJ colonial k@'loni@l colored 'kVlRd colorful 'kVlRf@l colors 'kVlRz colour 'kVlR coma 'kom@ comb kom combined k@m'bYnd
comedian k@'midi@n comet 'kAm@t comfort 'kVmfRt comfortable 'kVmfRt@b@l comma 'kAm@ comment 'kAmEnt comments 'kAmEnts committee k@'mIti commonly 'kAm@nli commotion k@'moS@n communication k@,myun@'keS@n
communism 'kAmy@,nIz@m communist 'kAmy@n@st company 'kVmp@,ni comparison k@m'pEr@s@n compass 'kVmp@s compelled k@m'pEld competing k@m'pitIN completed k@m'plit@d completely k@m'plitli
compliment 'kAmpl@mEnt comprehend ,kAmpri'hEnd comprehensive ,kAmpri'hEnsIv conceal k@n'sil conceited k@n'sit@d concept 'kAnsEpt concluded k@n'klud@d conditioner k@n'dIS@nR conduct 'kAnd@kt
conducted k@n'dVkt@d confess k@n'fEs confessed k@n'fEst confined k@n'fYnd confront k@n'frVnt confronted k@n'frVnt@d congratulate k@n'graC@,let congratulated k@n'graC@,letId conquer 'kANkR
conscience 'kAnS@ns conscientious ,kAnSi'EnS@s conscious 'kAnS@s consequence 'kAns@kw@ns consequences 'kAns@,kwEns@z conservative k@n'sRv@tIv consider k@n'sIdR considerably k@n'sIdR@bli
considerate k@n'sIdR@t consideration k@n,sIdR'eS@n conspiracy k@n'spIr@si constant 'kAnst@nt constantly 'kAnst@ntli consumed k@n'sumd contact 'kAn,takt contagious k@n'teJ@s contain k@n'ten
contains k@n'tenz contemporary k@n'tEmpR,Eri context 'kAntEkst continuously k@n'tInyu@sli contracted 'kAntrakt@d contradict ,kAntr@'dIkt contrary 'kAntrEri contribute k@n'trIbyut control k@n'trol
controversial ,kAntr@'vRS@l convenience k@n'viny@ns convenient k@n'viny@nt convey k@n've cooperate ko'ApR,et cooperation ko,ApR'eS@n cooperative ko'ApR,etIv corporate 'kOrpR@t corporations ,kOrpR'eS@nz
correct kR'Ekt corridor 'kOr@dR corrupt kR'Vpt corruption kR'VpS@n cost kAst cough kAf countryside 'kVntri,sYd coup ku courage 'kR@J courageous kR'eJ@s courses 'kOrs@z courteous 'kRti@s
courtesy 'kRt@si courtyard 'kOrt,yArd coward 'kWRd cowboy 'kW,bQ coworkers 'ko'wRkRz cozy 'kozi crawled krOld crawling 'krOlIN create kri'et created kri'et@d creation kri'eS@n creative kri'etIv
creativity ,krie'tIv@ti crisis 'krYs@s criticism 'krItI,sIz@m croatian kro'eS@n cruel 'kru@l cruelty 'krulti cuisine kwI'zin cupboard 'kVbRd curiosity ,kyUri'As@ti currency 'kR@nsi current 'kR@nt
curry 'kVri cursed kRst cursing 'kRsIN customer 'kVst@mR customers 'kVst@mRz czech CEk damiano dAmi'Ano danger 'denJR dangerous 'denJR@s dania 'deny@ daniel 'dany@l danish 'denIS daphnis 'dafn@s
david 'devId deadline 'dEd,lYn deaf dEf dealt dElt dearly 'dIrli debris d@'bri decade dE'ked decades dE'kedz decent 'dis@nt decided ,dI'sYdId deciding ,dI'sYdIN decisive dI'sYsIv decline dI'klYn
declined dI'klYnd decorate 'dEkR,et decorated 'dEkR,etId dedication ,dEd@'keS@n deepest 'dip@st deeply 'dipli deficit 'dEf@s@t define dI'fYn defined dI'fYnd definite 'dEf@n@t definitely 'dEf@n@tli
definition ,dEf@'nIS@n deleted dI'lit@d deliberately dI'lIbR@tli delicate 'dEl@k@t deliver dI'lIvR delivered dI'lIvRd democratic ,dEm@'kratIk demon 'dim@n demonstration ,dEm@n'streS@n denied dI'nYd
denmark 'dEn,mArk dentist 'dEnt@st deny dI'nY depressed dI'prEst depressing dI'prEsIN deprived dI'prYvd derived dR'Yvd described dI'skrYbd designated 'dEzIg,netId desperate 'dEsprIt dessert dI'zRt
detained dI'tend device dI'vYs devil 'dEv@l devoted dI'votId diabetes ,dY@'bitiz diabetic ,dY@'bEtIk diagnosed ,dY@g'nost diagnosis ,dY@g'nos@s dialect 'dY@,lEkt dialed 'dY@ld dialogue 'dY@,lOg
diana dY'an@ diarrhea ,dYR'i@ diary 'dYRi dictator dIk'tetR dictionary 'dIkS@,nEri diego di'ego differently 'dIfr@ntli difficulty 'dIf@k@lti dignity 'dIgn@ti dinar dI'nAr dinars 'dYnRz
dinosaur 'dYn@,sOr dinosaurs 'dYn@,sOrz diplomat 'dIpl@,mat direct dR'Ekt direction dR'EkS@n directly dR'Ektli disabled dI'seb@ld disagree dIs@'gri disagreed dIs@'grid disappear ,dIs@'pIr
disappearance ,dIs@'pIr@ns disappeared ,dIs@'pIrd disappoint ,dIs@'pQnt disappointed ,dIs@'pQntId disappointment ,dIs@'pQntm@nt discharged dIs'CArJd discipline 'dIs@pl@n discourage dI'skRIJ
discouraged dI'skR@Jd discover dI'skVvR discovered dI'skVvRd discovery dI'skVvRi discreet dI'skrit discuss dI'skVs disease dI'ziz disgrace dIs'gres dishonest dI'sAn@st dishwasher 'dIS,wASR
disliked dI'slYkt dismissed dI'smIst disneyland 'dIzni,land disorder dI'sOrdR disorganized dI'sOrg@,nYzd disoriented dI'sOri,EntId displeased dI'splizd disposal dI'spoz@l disrespectful ,dIsrI'spEktf@l
dissatisfied dI'sat@,sfYd distance 'dIst@ns distant 'dIst@nt distinct dI'stINkt distinction dI'stINkS@n distinguish dI'stINgwIS distress dI'strEs distributed dI'strIby@t@d district 'dIstrIkt
diverse dY'vRs divide dI'vYd divided dI'vYdId divine dI'vYn divorce dI'vOrs divorced dI'vOrst document 'dAky@mEnt documents 'dAky@m@nts doghouse 'dOg,hWs doll dAl domain do'men don't dont
donald 'dAn@ld donate 'do,net donated 'do,netId donations do'neS@nz doorbell 'dOr,bEl dose dos downstairs 'dWn'stErz downtown 'dWn'tWn dozen 'dVz@n dr drYv drama 'drAm@ drastically 'drastIkli
drawer drOr drawing 'drOIN dreamt drEmt driven 'drIv@n drought drWt drowsy 'drWzi dryer 'drYR duty 'duti dye dY dyed dYd eager 'igR earliest 'Rli@st earrings 'IrINz ease iz easiest 'izi@st
eclipse I'klIps economic ,Ek@'nAmIk ecosystem 'iko,sIst@m educated 'EJ@,ketId education ,EJ@'keS@n effect I'fEkt effectively I'fEktIvli effort 'EfRt ego 'igo egypt 'iJ@pt eiffel 'Yf@l einstein 'YnstYn
elaborate I'labr@t electrician IlEk'trIS@n electricity I,lEk'trIs@ti electronic ,I,lEk'trAnIk element 'El@m@nt elementary ,El@'mEntri elephant 'El@f@nt elevator 'El@,vetR elias @'lY@s
eligible 'El@J@b@l elite I'lit else's 'ElsIz elsewhere 'El,swEr email i'mel embarrass Im'bEr@s embarrassed Im'bEr@st embarrassing Im'bEr@sIN embassy 'Emb@si embrace Em'bres emma 'Em@ emotion I'moS@n
emotional I'moS@n@l emotionally I'moSn@li emotions I'moS@nz empathy 'Emp@Ti empire 'EmpYR employee Em'plQi employees Em'plQiz enabled E'neb@ld encourage En'kRIJ encouraged En'kRIJd endangered En'denJRd
endure End'yUr energetic ,EnR'JEtIk energy 'EnRJi engage En'geJ engaged En'geJd engagement En'geJm@nt engine 'EnJ@n engineer 'EnJ@'nIr england 'INgl@nd englishman 'INglISm@n enjoyable ,En'JQ@b@l
enough I'nVf entertained ,EntR'tend entertaining ,EntR'tenIN entertainment ,EntR'tenm@nt enthusiasm In'Tuzi,az@m enthusiastic In,Tuzi'astIk entitled En'tYt@ld entrance 'Entr@ns envelope 'Env@,lop
environment In'vYr@nm@nt environmental In,vYr@n'mEnt@l epidemic ,Ep@'dEmIk episode 'Ep@,sod equal 'ikw@l equally 'ikw@li equipped I'kwIpt era 'Er@ erupted ,i'rVptId escape I'skep escorted E'skOrtId
essential E'sEnS@l essentially E'sEnS@li estate I'stet esteem @'stim etc ,Et'sEtR@ eternal I'tRn@l europe 'yUr@p european ,yUr@'pi@n euros 'yu,roz evacuate I'vaky@,et even 'ivIn evening 'ivnIN
eventually I'vEnC@w@li everest 'EvR@st everybody 'Evri,bAdi everyday 'Evri'de everything 'Evri,TIN evil 'iv@l evolution ,Ev@'luS@n exaggerating Ig'zaJR,etIN examination Ig,zam@'neS@n
excellent 'Eks@l@nt exceptionally Ik'sEpS@n@li excess 'Ek,sEs excited Ik'sYt@d exciting Ik'sYtIN exclusively Iks'klusIvli executed 'Eks@,kyutId executive Ig'zEky@tIv exercise 'EksR,sYz
exhibition ,Eks@'bIS@n expectations ,EkspEk'teS@nz expelled Ik'spEld expenses Ik'spEns@z experience Ik'spIri@ns experiment Ik'spEr@m@nt expert 'EkspRt expertise ,EkspR'tiz expired Ik'spYrd
exploded Ik'splod@d explosion Ik'sploZ@n export 'EkspOrt exports 'EkspOrts exposure Ik'spoZR express Ik'sprEs external Ik'stRn@l extinct Ik'stINkt extinction Ik'stINkS@n extra 'Ekstr@
extraordinary ,Ekstr@'Ord@,nEri extreme Ek'strim extremely Ek'strimli eyebrows 'Y,brWz eyesight 'Y,sYt fabulous 'faby@l@s facebook 'fes,bUk factory 'faktRi failure 'felyR fallen 'fAl@n false fOls
familiar f@'mIlyR fantastic fan'tastIk fantasy 'fant@si farewell ,fEr'wEl farther 'fArDR fascist 'faSIst fashion 'faS@n fatal 'fet@l father 'fADR fatigue f@'tig favorite 'fevRIt favour 'fevR
favourite 'fevRIt february 'fEby@,wEri feedback 'fid,bak felix 'filIks female 'fi,mel fever 'fivR figure 'fIgyR filipino ,fIl@'pino final 'fYn@l finally 'fYn@li finance f@'nans finest 'fYn@st
fingernails 'fINgR,nelz fingerprints 'fINgR,prInts firefighters 'fYR,fYtRz fireplace 'fYR,ples firewood 'fYR,wUd fireworks 'fYr,wRks firing 'fYrIN flood flVd flowers 'flWRz fluency 'flu@nsi
fluent 'flu@nt fluid 'flu@d focus 'fok@s followers 'fAloRz foot fUt footage 'fUtIJ footprints 'fUt,prInts footsteps 'fUt,stEps forbid fR'bId forbidden 'fOrbId@n forecast 'fOr,kast forehead 'fOrhEd
foreign 'fOr@n forever fR'EvR forgave fR'gev forget fR'gEt forgive fR'gIv fortunate 'fOrC@n@t fortune 'fOrC@n fragile 'fraJ@l francis 'frans@s francisco fran'sIsko frantically 'frant@k@li
frequent 'frikw@nt frequently 'frikw@ntli friday 'frYdi front frVnt frost frOst fuels 'fyu@lz fuji 'fuJi fulfill fUl'fIl function 'fVNkS@n funniest 'fVni@st furry 'fRi further 'fRDR fyodor 'fyodR
gabor g@'bOr gabriel 'gebri@l galaxy 'gal@ksi garage gR'AZ gas gas gaza 'gAz@ gazelle g@'zEl generally 'JEnR@li generation ,JEnR'eS@n genius 'Jiny@s genre 'ZAnr@ gentleman 'JEnt@lm@n
gentlemen 'JEnt@lmIn genuine 'JEny@w@n genuinely 'JEny@w@nli geography Ji'Agr@fi georgia 'JOrJ@ german 'JRm@n germanic JR'manIk giant 'JY@nt gigantic JY'gantIk giraffe JR'af girlfriend 'gRl,frEnd
gone gOn governed 'gVvRnd government 'gVvRm@nt governor 'gVvRnR gradually 'graJu@li graduate 'graJ@w@t graduated 'graJu,etId graduating 'graJ@,wetIN graduation ,graJu'eS@n grandchildren 'gran,CIldr@n
granddaughter 'gran,dOtR grandfather 'grand,fADR grandma 'grandmA grandpa 'grand,pA grandparents 'grand,pEr@nts great gret grocery 'grosRi gross gros growling 'grolIN guarantee ,gEr@n'ti
guidance 'gYd@ns guided 'gYd@d guitar gI'tAr gunshot 'gVn,SAt gunshots 'gVn,SAts gustavo g@'stAvo habitat 'hab@,tat halfway 'haf'we halloween ,hal@'win hamburger 'hambRgR handbag 'hand,bag
handful 'hand,fUl handkerchief 'haNkRCIf handsome 'hans@m handwriting 'han,drYtIN hanged haNd hanging 'haNIN hangover 'haN,ovR harassed hR'ast harassing hR'asIN harbour 'hArbR hardware 'hAr,dwEr
harmonica hAr'mAnIk@ harry 'hEri hatred 'hetr@d hawaii h@'wY,i hawaiian h@'wY@n headache 'hE,dek headquarters 'hEd,kwOrtRz healthcare 'hElT,kEr heart hArt heartbroken 'hArt,brok@n heavier 'hEviR
heavily 'hEv@li hebrew 'hibru hedgehog 'hEJ,hAg height hYt heir Er helicopter 'hElI,kAptR herbs Rbz hero 'hIro heroes 'hIroz herself hR'sElf hesitation ,hEz@'teS@n himself hIm'sElf hiring 'hYrIN
hiroshima ,hIro'Sim@ history 'hIstRi hokkaido ho'kYdo hollywood 'hAli,wUd holmes homz homeland 'hom,land homemade 'hom'med homesick 'hom,sIk hometown 'hom,tWn homework 'hom,wRk honest 'An@st
honey 'hVni honeymoon 'hVni,mun honor 'AnR honour 'AnR horizon hR'Yz@n horrible 'hOr@b@l horrified 'hOr@,fYd horror 'hOrR horseback 'hOrs,bak hospitalized 'hAspIt@,lYzd hostile 'hAst@l hotel ho'tEl
hour 'WR hours 'WRz household 'hWs,hold housework 'hW,swRk housing 'hWzIN however ,hW'EvR howling 'hWlIN humanitarian ,hyu,man@'tEri@n humour 'hyumR hungarian h@N'gEri@n hungary 'hVNgRi
hurricane 'hR@,ken hurry 'hRi husband 'hVzb@nd hydrogen 'hYdr@J@n hyena hY'in@ hypothesis hY'pAT@s@s iceland 'Ysl@nd icelandic Y'slandIk iconic ,Y'kAnIk icy 'Ysi idea Y'di@ ideal Y'dil
identical Y'dEntIk@l identify Y'dEnt@,fY identity Y'dEntI,ti ideology ,Ydi'Al@Ji idiot 'I,di@t ignorance 'IgnR@ns ignorant 'IgnR@nt ignore ,Ig'nOr ignored ,Ig'nOrd illegal ,I'lig@l illegally ,I'lig@li
illiterate ,I'lItR@t imaginary ,I'maJ@,nEri imagination ,I,maJ@'neS@n imam 'Ymam immature ,Im@t'yUr immediate ,I'mi,di@t immediately ,I'mi,di@tli immigrant 'Im@gr@nt immigrants 'Im@gr@nts
impolite ,Imp@'lYt impress ,Im'prEs impressed ,Im'prEst improve ,Im'pruv inappropriate ,In@'propriIt incapable ,In'kep@b@l inclined ,In'klYnd included ,In'klud@d including ,In'kludIN income 'In,kVm
inconvenience ,Ink@n'viny@ns incorrect ,InkR'Ekt increasingly In'krisINli independence ,IndI'pEnd@ns independent ,IndI'pEnd@nt index 'IndEks individual ,Ind@'vIJ@w@l indonesia ,Indo'niZ@
indonesian ,Indo'niZ@n industrial ,In'dVstri@l industry 'Ind@stri inevitable ,I'nEv@t@b@l inexpensive ,InIk'spEnsIv infinite 'Inf@n@t influence 'Influ@ns influential ,Influ'EnS@l
information ,InfR'meS@n infrastructure ,Infr@'strVkCR ingredient ,In'gridi@nt ingredients ,In'gridi@nts inherit ,In'hEr@t inheritance ,In'hEr@t@ns inherited ,In'hEr@tId initiative ,I'nIS@tIv
injured 'InJRd insect 'In,sEkt insects 'In,sEkts insecure 'Ins@kyR inseparable ,In'sEpR@b@l insignificant ,InsIgn'yIfIk@nt inspire ,In'spYr inspired ,In'spYRd instagram ,Inst@,gram installed ,In'stOld
instance 'Inst@ns instant 'Inst@nt instantly 'Inst@ntli instinct 'InstINkt instincts 'InstINkts instrument 'Instr@m@nt insurance ,In'SUr@ns intelligible ,In'tEl@J@b@l intention ,In'tEnC@n
intentionally ,In'tEnS@n@li interact ,IntR'akt interest 'Intr@st interested 'Intr@stId interesting 'Intr@stIN interfere ,IntR'fIr internal ,In'tRn@l international ,IntR'naS@n@l internet 'IntR,nEt
interrupt ,IntR'Vpt interrupted ,IntR'VptId interview 'IntR,vyu into 'Intu intrigued 'Intrigd introduce ,Intr@'dus introduced ,Intr@'dust invaded ,In'ved@d invasion ,In'veZ@n invasive ,In'vesIv
investigation ,In,vEst@'geS@n investigator ,In'vEst@,getR invited ,In'vYt@d inviting ,In'vYtIN iran ,I'rAn iranian ,I'rAni@n iraq ,I'rAk irish 'YrIS iron 'YRn irrational ,I'raS@n@l isaac 'Yz@k
isabella ,Iz@'bEl@ islam ,I'slAm islamic ,Iz'lAmIk island 'Yl@nd isolated 'Ys@,let@d isolation ,Ys@'leS@n israel 'Izri@l israeli ,Iz'reli issue 'ISu istanbul ,IstAn'bul italian ,I'taly@n item 'Yt@m
items 'Yt@mz ivan 'Yv@n ivy 'Yvi jacob 'Jek@b jamal J@'mAl janeiro J@'nE,ro january 'Janyu,Eri japan J@'pan jealous 'JEl@s jellyfish 'JEli,fIS jerusalem JR'us@l@m jesus 'Jiz@s jewelry 'Ju@lri
joseph 'Jos@f journal 'JRn@l journalist 'JRn@l@st journey 'JRni judaism 'Jude,Iz@m julia 'July@ july ,Ju'lY junior 'JunyR jupiter 'Jup@tR jury 'JUri justify 'JVst@,fY kalman 'kalm@n karate kR'Ati
key ki keyboard 'ki,bOrd kidnapped 'kId,napt kidnappers 'kId,napRz kidnapping 'kId,napIN kilograms 'kIl@,gramz kilometres ,kI'lO,mVtRz kilos 'ki,loz kindergarten 'kIndR,gArt@n kindly 'kYndli
klingon 'klINg@n knowledge 'nAl@J kobe 'kobe korea ,kO'ri@ korean ,kO'ri@n la lA label 'leb@l labor 'lebR laboratory 'labr@,tOri laptop 'lap,tAp latest 'let@st laughter 'laftR layla 'lelA
leading 'lidIN leads lidz leftover 'lEf,tovR leftovers 'lEf,tovRz legal 'lig@l legally 'lig@li legionnaires 'liJ@,nErz legitimate l@'JIt@m@t lemonade 'lEm@'ned leopard 'lEpRd lesbian 'lEzbi@n
lettuce 'lEt@s liar 'lYR library 'lYbrE,ri libya 'lI,bi@ licence 'lYs@ns license 'lYs@ns lifestyle 'lYf,stYl lincoln 'lINk@n linguistic lIN'gwIstIk lion 'lY@n liquor 'lIkR lisa 'lis@ listener 'lIs@nR
literally 'lItR@li literary 'lItR,Eri literature 'lItR@CR lively 'lYvli livestock 'lYv,stAk local 'lok@l locate 'lo,ket located 'lo,ket@d location lo'keS@n loneliness 'lonlin@s longer 'lONgR
longest 'lONg@st lorenzo lR'Enzo lorry 'lOri los los lose luz loss lOs louis 'luIs lower 'loR loyalty 'lQ@lti lucy 'lusi luxurious l@g'ZRi@s luxury 'lVgZRi machinery m@'SinRi madly 'madli
madness 'madn@s madrid m@'drId magnetic mag'nEtIk magnificent mag'nIf@s@nt mailbox 'mel,bAks maintain men'ten majesty 'maJ@sti major 'meJR makeup 'me,kVp malaysia m@'leZ@ mali 'mAli
management 'man@Jm@nt manager 'man@JR mandatory 'mand@,tOri manipulate m@'nIpy@,let manipulated m@'nIpy@,letId manipulative m@'nIpy@,letIv mankind 'man'kYnd manufacturing ,many@'fakCRIN
manuscript 'many@,skrIpt marathon 'mEr@,TAn march mArC maria mR'i@ marie mR'i marijuana ,mEr@'wAn@ marilla mA'rIl@ marine mR'in mario 'mArio marriage 'mErIJ married 'mErid marry 'mEri
marshmallows 'mArS,mEloz masculine 'masky@l@n massachusetts ,mas@'Cus@ts massage m@'sAZ matthew 'maTyu mature m@'CUr maybe 'mebi mayor 'meR meaningful 'minINf@l meaningless 'minINl@s meantime 'min,tYm
mechanic m@'kanIk media 'midi@ medication ,mEd@'keS@n meditation ,mEd@'teS@n mediterranean ,mEd@tR'eni@n medium 'midi@m melissa m@'lIs@ memorize 'mEmR,Yz memory 'mEmRi menu 'mEnyu merely 'mIrli
messenger 'mEs@nJR meteor 'mitiR meter 'mitR meters 'mitRz metres 'mitRz michael 'mYk@l microphone 'mYkr@,fon microscope 'mYkr@,skop microwave 'mYkr@,wev midday 'mId,de milan m@'lAn military 'mIl@,tEri
minecraft 'mYn,kraft minister 'mIn@stR minor 'mYnR minute 'mIn@t minutes 'mIn@ts mira 'mIr@ miracle 'mIr@k@l miroslav 'mIr@slAv mischievous 'mIsC@v@s miserable 'mIzR@b@l misfortune mI'sfOrC@n
misleading mI'slidIN missiles 'mIs@lz misunderstanding ,mIs@ndR'standIN misunderstood ,mIs@ndR'stUd mobile 'mob@l model 'mAd@l moment 'mom@nt monday 'mVndi money 'mVni monk mVNk monkey 'mVNki
month mVnT monument 'mAnyum@nt moroccan mR'Ak@n morocco mR'Ako moron 'mO,rAn moses 'moz@s mosquito m@'skito mosquitoes m@'skitoz mostly 'mostli motel mo'tEl motion 'moS@n motivated 'mot@,vet@d
motivation ,mot@'veS@n motive 'motIv motives 'motIvz motor 'motR motorbike 'motR,bYk motorcycle 'motR,sYk@l mountainous 'mWnt@n@s moustache 'mV,staS mouths mWDz move muv movie 'muvi mozart 'mozArt
mr 'mIstR mrs 'mIsIz ms mIz mt mWnt muhammad mU'hAm@d multiple 'mVlt@p@l munich 'myunIk muscle 'mVs@l muscles 'mVs@lz muscular 'mVsky@lR museum myu'zi@m muslim 'mVzl@m mustache 'mV,staS mustn't 'mVs@nt
mutually 'myuCu@li naive ,nY'iv naked 'nek@d narrative 'nar@tIv national 'naS@n@l nationality ,naS@'nal@ti natural 'naCR@l naturally 'naCR@li nature 'neCR nauseous 'nOS@s nazi 'nAtsi nearby 'nIr'bY
nearly 'nIrli necessarily ,nEs@'sEr@li necessary 'nEs@,sEri negative 'nEg@tIv neglect n@'glEkt neglected n@'glEkt@d negotiate n@'goSi,et negotiations n@,goSi'eS@nz neighborhood 'nebR,hUd
neighboring 'nebRIN neighbour 'nebR neighbourhood 'nebR,hUd neutral 'nutr@l newspaper 'nuz,pepR nightmare 'nYt,mEr nineteen 'nYn'tin nobel no'bEl nobody 'no,bA,di nonsense 'nAnsEns norris 'nOrIs
northern 'nOrDRn norwegian ,nOr'wiJ@n notebook 'not,bUk noted 'not@d nothing 'nVTIN notice 'not@s noticed 'not@st notified 'not@,fYd notify 'not@,fY notion 'noS@n notorious no'tOri@s novel 'nAv@l
november no'vEmbR nowadays 'nW@,dez nowhere 'no,wEr nuclear 'nukliR nurses 'nRs@z nursing 'nRsIN obama ,o'bAm@ obedient o'bidi@nt obey o'be obnoxious Ab'nAkS@s oboe 'obo observant @b'zRv@nt
observation ,AbzR'veS@n observe @b'zRv observed @b'zRvd obsessed @b'sEst obstacle 'Abst@k@l obstacles 'Abst@k@lz obstinate 'Abst@n@t obtain @b'ten obviously 'Abvi@sli occasion @'keZ@n
occasionally @'keZ@n@li occupation ,Aky@'peS@n occupied 'Aky@,pYd occur @'kR occurred @'kRd ocean 'oS@n october Ak'tobR odor 'odR offend @'fEnd offended @'fEnd@d offense @'fEns offer 'OfR
officer 'Of@sR ohio o'hYo olivia o'lIvi@ olympic o'lImpIk ongoing 'An,goIN onion 'Vny@n onions 'Vny@nz online 'On,lYn ontario An'tErio onto 'Antu opening 'op@nIN opera 'Apr@ operator 'ApR,etR
opponent @'pon@nt opportunity ,ApR'tun@ti oppose @'poz opposed @'pozd opposite 'Ap@z@t optimism 'Apt@,mIz@m orange 'Or@nJ orchestra 'Ork@str@ ordinary 'Ord@,nEri organism 'Org@,nIz@m original R'IJ@n@l
originally R'IJ@n@li osaka o'sAk@ other 'VDR otherwise 'VDR,wYz our 'WR outdoors 'Wt'dOrz outside 'Wt'sYd outstanding ,Wt'standIN oven 'Vv@n overhead 'ovR'hEd overheard 'ovR'hRd overlooked 'ovR,lUkt
overnight 'ovR'nYt overseas 'ovR'siz overslept ,ovR'slEpt overweight ,ovR'wet overwhelmed ,ovR'wElmd overwhelming ,ovR'wElmIN owed od owl Wl own on oxford 'AksfRd ozone 'o,zon pajamas p@'JAm@z
pakistan 'pakI,stan palestine 'pal@,stYn pandemic pan'dEmIk paperwork 'pepR,wRk parade pR'ed paradise 'pEr@,dYs paragraph 'par@,graf parallel 'pEr@,lEl paralyzed 'pEr@,lYzd paranoid 'pEr@,nQd
paris 'pErIs parliament 'pArl@m@nt parole pR'ol parrot 'pEr@t participants pAr'tIs@p@nts participate pAr'tIs@,pet particles 'pArt@k@lz particular pR'tIky@lR particularly ,pAr'tIky@lRli
passenger 'pas@nJR passengers 'pas@nJRz passionate 'paS@n@t pasta 'pAst@ pastry 'pestri patiently 'peS@ntli patio 'pati,o paycheck 'pe,CEk peculiar p@'kyulyR penalty 'pEn@lti penis 'pinIs
perfectly 'pRf@ktli perhaps pR'haps period 'pIri@d perish 'pErIS permanently 'pRm@n@ntli persian 'pRZ@n personally 'pRs@n@li persuade pR'swed persuasive pR'swesIv pessimistic ,pEs@'mIstIk peter 'pitR
petrol 'pEtrol pharaoh 'fEro phase fez phenomenon f@'nAm@,nAn philippines 'fIl@,pinz philosopher f@'lAs@fR philosophy f@'lAs@fi photograph 'fot@,graf photographer f@'tAgr@fR photos 'fo,toz
physical 'fIzIk@l physically 'fIzIk@li physician f@'zIS@n physicist 'fIzIsIst piano pi'ano picasso pI'kAso pilot 'pYl@t pineapple 'pY,nap@l pint pYnt pirate 'pYr@t pizza 'pits@ pizzeria ,pitsR'i@
plague pleg pleaded 'plidId pleasant 'plEz@nt plumber 'plVmR plural 'plUr@l pm 'pi'Em poem 'po@m poet 'po@t poetry 'po@tri poland 'pol@nd polar 'polR police p@'lis policeman p@'lism@n
policemen p@'lismIn policy 'pAl@si polite p@'lYt politically p@'lItIk@li politics 'pAl@,tIks polluted p@'lutId poor pur popular 'pApy@lR popularity ,pApy@'lEr@ti populated 'pApy@,letId
population ,pApy@'leS@n porch pOrC portrait 'pOrtr@t portugal 'pOrC@g@l portuguese 'pOrC@,giz possess p@'zEs possessed p@'zEst possession p@'zES@n postcard 'post,kArd poster 'postR postpone post'pon
postponed post'pond potato p@'te,to potatoes p@'tetoz poured pOrd pouring 'pOrIN practically 'praktIkli practise 'praktIs precise prI'sYs precisely prI'sYsli pregnancy 'prEgn@nsi pregnant 'prEgn@nt
prejudice 'prEJ@dIs prejudiced 'prEJ@d@st preparation ,prEpR'eS@n prepare pri'pEr prepared pri'pErd prescribed pri'skrYbd presence 'prEz@ns present 'prEz@nt presentation ,prEz@n'teS@n
presented pri'zEntId presidential ,prEz@'dEnS@l pressure 'prESR pretend pri'tEnd pretended pri'tEndId pretending pri'tEndIN pretty 'prIti previous 'privi@s primarily prY'mEr@li primary 'prY,mEri
princess 'prInsEs principle 'prIns@p@l principles 'prIns@p@lz prior 'prYR prioritize prY'Or@,tYz priority prY'Or@ti prisoner 'prIz@nR privacy 'prYv@si private 'prYv@t privilege 'prIvl@J
probably 'prAb@,bli problem 'prAbl@m procedure pr@'siJR process 'prA,sEs product 'prAd@kt productivity ,prod@k'tIv@ti products 'prAd@kts profile 'pro,fYl profitable 'prAf@t@b@l profound pro'fWnd
program 'pro,gram programme 'pro,gram progress 'prA,grEs progressing pr@'grEsIN prohibited pro'hIb@t@d promise 'prAm@s promised 'prAm@st promoted pr@'motId promoting pr@'motIN promotion pr@'moS@n
pronouns 'pronWnz pronunciation pro,nVnsi'eS@n proofread 'pru,frid propaganda ,prAp@'gand@ proper 'prApR properly 'prApRli property 'prApRti proposal pr@'poz@l prosperity prA'spEr@ti protein 'pro,tin
protesters 'pro,tEstRz prove pruv proverb 'prAvRb provided pr@'vYdId providing pr@'vYdIN province 'prAv@ns provoked pr@'vokt psychiatric ,sYki'atrIk psychiatrist s@'kY@tr@st psychic 'sYkIk
psychological ,sYk@'lAJIk@l psychologist sY'kAl@J@st psychology sY'kAl@Ji publicly 'pVblIkli pudding 'pUdIN punctual 'pVNkCu@l punctuation ,pVNkCu'eS@n punish 'pVnIS punished 'pVnISt
punishment 'pVnISm@nt purchase 'pRC@s purchased 'pRC@st purpose 'pRp@s pursue pR'su pursuit pR'sut putin 'putIn qualified 'kwAl@,fYd quarantine 'kwOr@n,tin quarrel 'kwOr@l queue kyu rachel 'reC@l
racism 're,sIz@m racist 'resIst radar 're,dAr radiation ,redi'eS@n radio 'redi,o ranger 'renJR rapidly 'rap@dli rational 'raS@n@l ravenswood 'rev@nz,wUd react ri'akt reaction ri'akS@n reads ridz
realise 'ri@,lYz realised 'ri@,lYzd realistic ,ri@'lIstIk reality ,ri'al@,ti realize 'ri@,lYz realized 'ri@,lYzd reasonable 'riz@n@b@l rebuild ri'bIld recalled rI'kOld receipt rI'sit recent 'ris@nt
recently 'ris@ntli recipe 'rEs@pi recognition ,rEk@g'nIS@n recommend ,rEk@'mEnd recommendation ,rEk@m@n'deS@n reconsider ,rik@n'sIdR recover rI'kVvR recovered r@'kVvRd recycled ri'sYk@ld
referee ,rEfR'i refreshed ri'frESt refrigerator r@'frIJR,etR refuge 'rEfyuJ refugee 'rEfyuJi refugees 'rE,fyuJiz regained ri'gend regard rI'gArd regime r@'Zim region 'riJ@n register 'rEJIstR
registration ,rEJI'streS@n regret r@'grEt regular 'rEgy@lR regularly 'rEgy@lRli regulations ,rEgy@'leS@nz relation ri'leS@n relations ri'leS@nz relationship ri'leS@n,SIp relative 'rEl@tIv
relatively 'rEl@tIvli relatives 'rEl@tIvz release ri'lis released ri'list relevant 'rEl@v@nt religion rI'lIJ@n religions ri'lIJ@nz religious rI'lIJ@s rely rI'lY remarried ri'mErid remind ri'mYnd
remove ri'muv removed ri'muvd renaissance ,rEn@'sAns renew rI'nu renewable ri'nu@b@l repainted ri'pentId repay ri'pe replace ,ri'ples replacement rI'plesm@nt reply rI'plY represent ,rEprI'zEnt
representative ,rEpr@'zEnt@tIv republic ri'pVbl@k reputation ,rEpy@'teS@n required ri'kwYRd requirements rI'kwYrm@nts requires ri'kwYRz rescue 'rEskyu research ri'sRC researcher 'risRCR
researchers 'risRCRz reservation ,rEzR'veS@n resignation ,rEz@g'neS@n resolution ,rEz@'luS@n resolve ri'zAlv resolved ri'zAlvd resource 'risOrs resourceful ri'sOrsf@l resources 'risOrsIz
responsibility ri,spAns@'bIl@ti responsible ri'spAns@b@l restaurant 'rEstR,Ant restrain ri'stren restricted ri'strIkt@d restrictions ri'strIkS@nz resumed rI'zumd retire rI'tYr retired rI'tYrd
retirement ri'tYRm@nt reunion ri'uny@n reveal rI'vil revealed rI'vild revenge ri'vEnJ revenue 'rEv@,nu review ,ri'vyu revolution ,rEv@'luS@n revolutionary ,rEv@'luS@,nEri reward rI'wOrd rewrite ri'rYt
ridiculous rI'dIky@l@s rima 'rim@ ringing 'rININ rio 'rio rival 'rYv@l river 'rIvR rodrigo r@'drigo rolled rold roller 'rolR rolling 'rolIN romance ro'mans romanian ro'meni@n romantic ro'mantIk
rough rVf routine ru'tin ruin 'ru@n ruined 'ru@nd rumour 'rumR rural 'rUr@l rustling 'rVslIN ruthless 'ruTl@s sacred 'sekr@d sacrifice 'sakr@,fYs safety 'sefti sahara s@'hEr@ salas 'sAlAz
salesman 'selzm@n salmon 'sam@n salon s@'lAn sanctions 'saNkS@nz santiago ,santi'Ago sara 'sEr@ sarah 'sEr@ sarcastic sAr'kastIk satan 'set@n satisfactory ,sat@'sfaktri satisfied 'sat@,sfYd
satisfy 'sat@,sfY sato 'sAto saturday 'satRdi sausage 'sOs@J scarce skErs scarcely 'skErsli scenario sI'nErio scenery 'sinRi schedule 'skEJUl scholarship 'skAlR,SIp scientific ,sY@n'tIfIk
scientist 'sY@ntIst scientists 'sY@ntIsts scissors 'sIzRz scorpion 'skOrpi@n screwdriver 'skru,drYvR search sRC seasick 'si,sIk seaside 'si,sYd season 'siz@n seatbelt 'sit,bElt secluded sI'kludId
secondary 'sEk@n,dEri secret 'sikr@t secretary 'sEkr@,tEri secretive 'sikr@tIv secular 'sEky@lR secure sI'kyUr seemingly 'simINli selected s@'lEktId senate 'sEn@t senior 'sinyR sensation sEn'seS@n
sensed sEnst senses 'sEnsIz separately 'sEpR@tli separation ,sEpR'eS@n september sEp'tEmbR series 'sIriz seriously 'sIri@sli settlement 'sEt@lm@nt seventeen 'sEv@n'tin several 'sEvr@l severe s@'vIr
sew so sewing 'soIN sexual 'sEkSu@l sexually 'sEkSu@li shakespeare 'Sek,spir shall Sal shalt Salt shampoo Sam'pu shanghai 'SaN'hY sheer SIr sheets Sits shepherd 'SEpRd sherlock 'SR,lAk shiny 'SYni
shivering 'SIvRIN shoe Su shoelaces 'Su,les@z shoes Suz shoulder 'SoldR shoved SVvd shovel 'SVv@l siberia sY'bIri@ sibling 'sIblIN sidewalk 'sY,dwOk signal 'sIgn@l signature 'sIgn@CR
significance s@g'nIfIk@ns significant s@g'nIfIk@nt silence 'sYl@ns sincere sIn'sIr sizes 'sYz@z skier skYr skiing 'skiIN skura 'skUrA slavery 'slevRi slavic 'slAvIk slovak 'slovak slower 'sloR
smooth smuD snapchat 'snap,Cat snowman 'sno,man soccer 'sAkR social 'soS@l socially 'soS@li society s@'sY@ti sofa 'sof@ software 'sOf,twEr solar 'solR soldier 'solJR soldiers 'solJRz solely 'so@li
solitary 'sAl@,tEri solo 'so,lo somebody 'sVm,bAdi someplace 'sVm,ples something 'sVmTIN somewhat 'sVm'wVt son sVn songwriter 'sON,rYtR soul sol south sWT southeast ,sW'Tist southern 'sVDRn
soviet 'sovi@t spa spA spacecraft 'spe,skraft spaceship 'spes,SIp spaghetti sp@'gEti specialty 'spES@lti species 'spiSiz specifically sp@'sIfIkli spectacular spEk'taky@lR spectators 'spEktetRz
speechless 'spiCl@s spicy 'spYsi spirit 'spIr@t spiritual 'spIrI,Cu@l sponge spVnJ spontaneous spAn'teni@s squirrel 'skwR@l st strit stadium 'stedi@m stared stErd staring 'stErIN statue 'sta,Cu
steak stek stepfather 'stEp,fADR stew stu stolen 'stol@n stomach 'stVm@k stranger 'strenJR strategic str@'tiJIk strawberries 'strO,bEriz strawberry 'strO,bEri strongest 'strONg@st strongly 'strONli
stubborn 'stVbRn studio 'studi,o subscribed s@b'skrYbd substance 'sVbst@ns subtitles 'sVb,tYt@lz suburb 'sVbRb suburbs 'sVbRbz subway 'sVb,we succeed s@k'sid success s@k'sEs suddenly 'sVd@nli sue su
sugar 'SUgR suggest s@'JEst suggested s@'JEstId suggestion s@'JEsC@n suicide 'su@,sYd sunglasses 'sVn,glasIz sunset 'sVn,sEt sunshine 'sVn,SYn superior su'pIriR supermarket 'supR,mArkIt
supervisor 'supR,vYzR supplies s@'plYz supply s@'plY support s@'pOrt suppose s@'poz supposed s@'pozd supposedly s@'poz@dli suppress s@'prEs surface 'sRf@s surname 'sR,nem surprisingly sR'prYzINli
surrender sR'EndR surrounded sR'WndId surrounding sR'WndIN surveillance sR'vel@ns survey sR've survive sR'vYv susan 'suz@n sushi 'suSi suspect s@'spEkt suspended s@'spEndId swamp swAmp sweat swEt
sweater 'swEtR sweden 'swid@n swedish 'swidIS switzerland 'swItsRl@nd swollen 'swol@n sword sOrd sworn swOrn tablecloth 'teb@l,klOT tablet 'tabl@t tagalog 'tag@,lAg taiwan 'tY'wAn taken 'tek@n
taking 'tekIN talkative 'tOk@tIv taller 'tOlR tallest 'tOlIst tanaka tA'nAk@ target 'tArg@t tasted 'testId tasty 'testi tatar ,tA'tAr tattoo ,ta'tu tease tiz teased tizd teasing 'tizIN tech tEk
technical 'tEknIk@l technique tEk'nik technological ,tEkn@'lAJIk@l technology tEk'nAl@Ji teenage 'ti,neJ teenager 'ti,neJR telegram 'tEl@,gram telephoned 'tEl@,fond telescope 'tEl@,skop
television 'tEl@,vIZ@n temperature 'tEmpr@CR temporarily ,tEmpR'Er@li temporary 'tEmpR,Eri temptation tEm'teS@n tendency 'tEnd@nsi tennis 'tEn@s tequila t@'kil@ terrific tR'IfIk terrified 'tEr@,fYd
terrifying 'tEr@,fYIN territory 'tErI,tOri terrorism 'tErR,Iz@m terrorist 'tErRIst testify 'tEst@,fY testimony 'tEst@,moni texas 'tEks@s th 'ti'eC thai tY thailand 'tY,land than Dan
thanksgiving ,TaNks'gIvIN theater 'Ti@tR theatre 'Ti@tR their DEr theory 'TIri therapy 'TEr@pi there'll 'DEr@l therefore 'DEr,fOr thesis 'Tis@s they're DEr thirteen 'TR'tin thomas 'tAm@s
thoroughly 'TRoli thou DW though Do threat TrEt threatened 'TrEt@nd threatening 'TrEt@nIN throughout Tru'Wt thursday 'TRz,de thus DVs thy DY ticklish 'tIk@lIS tidy 'tYdi tiger 'tYgR tiny 'tYni
tiring 'tYrIN titanic tY'tanIk tobacco t@'ba,ko together t@'gEDR tokyo 'toki,o tomato t@'me,to tomatoes t@'metoz tomb tum ton tVn tons tVnz tony 'toni torch tOrC tornado tOr'ne,do tortoise 'tOrt@s
totally 'tot@li touch tVC tough tVf tour tUr tourists 'tUr@sts tournament 'tUrn@m@nt toward t@'wOrd towards t@'wOrdz traditionally tr@'dIS@n@li transfer tran'sfR transferred tran'sfRd
transform tran'sfOrm transformed tran'sfOrmd transgender 'tranz'JEndR transition tran'zIS@n translate tranz'let translation tranz'leS@n transmitted tran'smItId transparent tran'spEr@nt
transport tran'spOrt transportation ,transpR'teS@n triangle 'trY,aNg@l triumph 'trY@mf trojan 'troJ@n trombone trAm'bon trophy 'trofi truly 'truli trustworthy 'trVs,twRDi truth truT tuesday 'tuzdi
tunisia ,tu'niZ@ twentieth 'twEnti@T typhoon ,tY'fun typically 'tIpIkli typing 'tYpIN tyre tYr tyres 'tYRz ukraine yu'kren ukrainian yu'kreni@n ultimate 'Vlt@m@t umbrella @m'brEl@ unable @'neb@l
unacceptable ,Vnak'sEpt@b@l unafraid ,Vn@'fred unaware ,Vn@'wEr unbearable @n'bEr@b@l unbiased ,Vn'bY@st uncertainty @n'sRt@nti uncle 'VNk@l unclear @n'klIr uncomfortable @n'kVmfRt@b@l
unconscious ,Vn'kAnS@s unconvinced ,Vnk@n'vInst undecided ,VndI'sYdId underestimate 'VndR'Est@,met undergo ,VndR'go underground 'VndR,grWnd underneath ,VndR'niT understand ,VndR'stand
understood ,VndR'stUd underwater 'VndR,wOtR underwear 'VndR,wEr undone @n'dVn undressed @n'drEst uneasy @'nizi unemployed ,VnEm'plQd unemployment ,VnIm'plQm@nt unexpected ,VnIk'spEktId
unfamiliar ,Vnf@'mIlyR unforgettable ,VnfR'gEt@b@l unfortunate @n'fOrC@n@t unfortunately @n'fOrC@n@tli unfriendly @n'frEndli uniform 'yun@,fOrm unimpressed ,VnIm'prEst unite 'yu,nYt united yu'nYtId
unity 'yun@ti universal ,yun@'vRs@l universe 'yun@,vRs unknown @n'non unless @n'lEs unlock @n'lAk unlocked @n'lAkt unmarried @n'mErid unnatural @n'naCR@l unnecessary @n'nEs@,sEri unpleasant @n'plEz@nt
unpopular ,Vn'pApy@lR unprecedented @n'prEsI,dEntId unreasonable @n'rizn@b@l unstable @n'steb@l unto 'Vntu unusual @n'yu,Zu@l unusually @n'yu,Zu@li unwilling @n'wIlIN upon @'pAn upset @p'sEt
upside 'Vp'sYd upstairs @p'stErz uranus 'yur@n@s urgently 'RJ@ntli urine 'yR@n usage 'yus@J used yuzd useful 'yusf@l useless 'yusl@s using 'yuzIN usual 'yuZ@w@l usually 'yuZ@w@li vacant 'vek@nt
vacation ve'keS@n vaccine ,vak'sin vacuum 'vakyum vague veg valuable 'valy@b@l value 'valyu vampire 'vampYr vancouver van'kuvR vanilla v@'nIl@ variety vR'Y@ti vegetable 'vEJt@b@l vegetables 'vEJt@b@lz
vegetarian ,vEJ@'tE,ri@n vehicle 'vihIk@l venus 'vin@s verify 'vEr@,fY verses 'vRs@z veterinarian ,vEtr@'nEri@n vibrant 'vYbr@nt victory 'vIktRi video 'vIdio vienna vi'En@ vietnam vi,Et'nAm
vietnamese vi,EtnA'mis villagers 'vIlIJRz violently 'vY@l@ntli violin vY@'lIn viral 'vYr@l virginia vR'JIny@ virtue 'vRCu virus 'vYr@s visa 'viz@ visual 'vIZ@w@l vital 'vYt@l vitamin 'vYt@m@n
vitamins 'vYt@m@nz vladimir v'lad@mIr vocabulary vo'kaby@,lEri volcanic vAl'kanIk volcano vAl'keno volleyball 'vAli,bOl volume 'vAlyum vomit 'vAm@t voyage 'vQ@J vulnerable 'vVlnR@b@l walid wA'lid
walmart 'wOl,mArt wanna 'wAn@ warehouse 'wEr,hWs warrant 'wOr@nt warrior 'wOriR washes 'wASIz washington 'wASINt@n wasted 'westId wasting 'westIN watermelon 'wOtR,mEl@n watson 'wAts@n weapon 'wEp@n
weapons 'wEp@nz wearing 'wErIN wednesday 'wEnzdi weekends 'wi,kEndz weird wIrd welfare 'wEl,fEr whatever ,wV'tEvR whatsoever ,wVtso'EvR wheelchair 'wil,CEr whenever wE'nEvR whereas wE'raz
wherever wE'rEvR whilst wYlst whistling 'wIslIN whoever hu'EvR whom hum whose huz wicked 'wIk@d widespread 'wYd'sprEd wikipedia 'wIki,pi,di@ wildlife 'wYld,lYf william 'wIly@m willingly 'wIlINli
wisdom 'wIzd@m withdraw wID'drO withdrew wIT'dru within wI'DIn without wI'TWt wolf wUlf wolves wUlvz woman 'wUm@n women 'wIm@n wool wUl workplace 'wRk,ples workshop 'wRk,SAp worldwide 'wRl'dwYd
worn wOrn worried 'wRid worry 'wRi worthwhile 'wR'TwYl worthy 'wRDi wounded 'wundId wounds wundz yacht yAt yamada y@'mAd@ ye yi yeah ya yoga 'yog@ yogurt 'yogRt young yVN younger 'yVNgR
youngest 'yVNg@st yourself yR'sElf yourselves yUr'sElvz yuri 'yUri zionism 'zY@,nIz@m zionist 'zY@nIst zodiac 'zodi,ak
`;
