$ErrorActionPreference="Stop"
New-Item -ItemType Directory -Force work/voice-test | Out-Null
$s=New-Object -ComObject SAPI.SpVoice
$s.Voice=$s.GetVoices("Language=804").Item(0)
$i=0
foreach($t in '今天卖面收了八百六十元','进货鱼籽花了一百二十块五','外卖到账二百三十六元八角','买鸡蛋三十二块五毛','昨天营业额一千零八十元','支付水费九十六元八角六分','卖了十二碗鱼籽炸酱面每碗十八元','采购黄瓜五斤每斤三块六','堂食卖出二十份热干面共收一百八十元','面粉支出四十五点六元'){
$file=New-Object -ComObject SAPI.SpFileStream
$file.Format.Type=18
$file.Open("$PWD/work/voice-test/$i.wav",3)
$s.AudioOutputStream=$file
[void]$s.Speak($t)
$file.Close()
$i++
}
