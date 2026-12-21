// Each passage is spoken by one person. Sentence boundaries are also replay points.
export const bank = {
  cafe: [
    {
      level: 'A1',
      lines: [
        ['Your tea is ready.', '你的茶好了。'],
        ['Your sandwich will take five more minutes.', '你的三明治还要等五分钟。'],
      ],
      question: '现在可以拿走什么？',
      options: ['只有三明治', '只有茶', '茶和三明治'],
      answer: 1,
      why: '听到 “Your tea is ready” 就知道茶好了。“five more minutes” 指三明治还要等五分钟，所以现在不能两样都拿。',
    },
    {
      level: 'A2',
      lines: [
        ['We usually close at six.', '我们平时六点关门。'],
        ["Tonight we're open until seven for the book club.", '今晚有读书会，我们营业到七点。'],
        ['The kitchen still closes at five, though.', '不过厨房还是五点停止供餐。'],
      ],
      question: '今晚厨房几点停止供餐？',
      options: ['五点', '六点', '七点'],
      answer: 0,
      why: '“still closes at five” 里的 still 表示时间照旧。延长到七点的是咖啡馆的营业时间，厨房没有跟着延长。',
    },
    {
      level: 'B1',
      lines: [
        [
          "I'm afraid we've run out of oat milk, so I haven't made your latte yet.",
          '抱歉，燕麦奶用完了，所以你的拿铁我还没做。',
        ],
        ['We do have soy milk if that works for you.', '如果你能接受的话，我们还有豆奶。'],
        [
          'Otherwise, I can cancel the drink and give you a refund.',
          '要不然，我可以帮你取消这杯饮料并退款。',
        ],
      ],
      question: '如果顾客还想喝拿铁，店员目前能提供哪种选择？',
      options: ['喝已经做好的燕麦奶拿铁', '改用普通牛奶重新做一杯', '确认后用豆奶做一杯'],
      answer: 2,
      why: '“run out of oat milk” 说明燕麦奶已用完。“soy milk if that works for you” 是在征求是否接受豆奶。店员还没动手，也没提到普通牛奶。',
    },
    {
      level: 'B2',
      lines: [
        [
          "You're welcome to keep working here after lunch, but we do ask people with laptops to move to the long table by the window at noon.",
          '午饭后你可以继续在这里办公，不过到中午十二点，我们会请用电脑的客人移到窗边的长桌。',
        ],
        [
          'That leaves the smaller tables free for people ordering lunch.',
          '这样小桌就能留给来吃午饭的客人。',
        ],
        [
          "If you'd rather stay where you are, just put the laptop away until two.",
          '如果你更愿意坐在原位，把电脑收起来，等到两点再用就行。',
        ],
      ],
      question: '中午十二点半，坐在小桌旁的顾客想继续用电脑，该怎么办？',
      options: ['在小桌点一份午餐', '换到窗边的长桌', '离店等到两点再回来'],
      answer: 1,
      why: '“move to the long table” 给出了继续用电脑的办法。“until two” 只限制留在原座的顾客，点午餐也没有被列为例外。',
    },
    {
      level: 'C1',
      lines: [
        [
          'At first glance, our trial of half-price pastries after four looks like a runaway success.',
          '乍一看，我们试行的四点后糕点半价活动似乎大获成功。',
        ],
        ['We barely threw anything away last week.', '上周几乎没有糕点要扔。'],
        [
          'What gives me pause is that several regulars who used to buy a pastry with their afternoon coffee now come back for it on the way home.',
          '让我有些犹豫的是，有几位老顾客以前喝下午咖啡时就会买块糕点，现在却改成下班回家时再来买。',
        ],
        [
          "I'd want to see what we're taking in over the whole day before making the offer permanent.",
          '在把优惠长期保留下来之前，我想先看看全天的营业收入。',
        ],
      ],
      question: '说话人为什么还不愿把半价活动长期保留下来？',
      options: [
        '部分原价销售可能变成了折扣销售',
        '当天卖不完的糕点可能反而更多了',
        '常客可能已经不再来店里买咖啡了',
      ],
      answer: 0,
      why: '常客 “come back for it on the way home” 表明他们把购买时间推迟了。少浪费并不保证全天收入上升。“barely threw anything away” 恰好排除了剩得更多这一项。',
    },
  ],
  meeting: [
    {
      level: 'A1',
      lines: [
        ['Our meeting starts at ten.', '我们的会议十点开始。'],
        ['Please come to room twelve.', '请到十二号会议室。'],
      ],
      question: '会议在哪里开？',
      options: ['二号会议室', '十号会议室', '十二号会议室'],
      answer: 2,
      why: '“room twelve” 是十二号会议室。“at ten” 里的 ten 说的是开会时间。',
    },
    {
      level: 'A2',
      lines: [
        ['Our team meeting has moved from Tuesday to Thursday.', '我们的组会从周二改到了周四。'],
        ['Please send me your notes by Wednesday morning.', '请在周三上午之前把笔记发给我。'],
        ['I need an afternoon to read them.', '我需要一个下午来读这些笔记。'],
      ],
      question: '最晚什么时候要把笔记发给说话人？',
      options: ['周二上午', '周三上午', '周四上午'],
      answer: 1,
      why: '“by Wednesday morning” 给出提交截止时间。周四是改后的会议日期，那天再发就来不及了。',
    },
    {
      level: 'B1',
      lines: [
        [
          "Maya's train is running late, so Sam will take us through the sales figures this morning.",
          '玛雅的火车晚点了，所以今天上午由萨姆带大家看销售数据。',
        ],
        ['Maya can still join us by phone for questions.', '到提问环节，玛雅还是可以打电话参加的。'],
        [
          "Let's save anything about the new prices until she's on the line.",
          '有关新价格的问题，等她接入电话后再问吧。',
        ],
      ],
      question: '大家什么时候可以问新价格的事？',
      options: ['玛雅接入电话后', '萨姆开始讲销售数据时', '玛雅到达办公室后'],
      answer: 0,
      why: '“until she’s on the line” 意思是等她接通电话。萨姆只负责先讲数据，提问也不用等玛雅本人赶到。',
    },
    {
      level: 'B2',
      lines: [
        [
          "I'm happy for you to walk the client through the new design on Friday.",
          '周五你可以向客户详细介绍新设计。',
        ],
        [
          "The trouble is, the delivery dates on the last slide assume we can start testing next week, and we haven't heard back from the lab.",
          '问题是，最后一页的交付日期是假设我们下周就能开始测试，可实验室还没给我们回音。',
        ],
        [
          'Leave that slide out for now, even if they ask how soon we can deliver.',
          '暂时先把那一页拿掉，就算客户问最快何时能交付也别展示。',
        ],
      ],
      question: '周五向客户展示时，应该如何处理？',
      options: [
        '等实验室回复后再安排整场展示',
        '客户问起时才展示交付日期',
        '照常介绍设计，略过交付日期那页',
      ],
      answer: 2,
      why: '“Leave that slide out” 指略过那一页。“even if they ask” 强调客户追问也不例外。开头已经同意周五展示设计。',
    },
    {
      level: 'C1',
      lines: [
        [
          'The minutes say we agreed to switch suppliers, which strikes me as a bit of a stretch.',
          '纪要写的是我们同意更换供应商，我看这个说法有点过头了。',
        ],
        [
          "Nobody objected to asking for a second quote, I'll grant you that.",
          '我承认，大家都不反对再找一家报价。',
        ],
        [
          "But given that half the people responsible for signing off on a switch had already left, I'd be wary of reading much into their silence.",
          '不过，有权批准更换供应商的人当时已经走了一半，我不会对他们的沉默作太多解读。',
        ],
        ['Could we get that distinction on the record?', '我们能把这两件事的区别在纪要里写清楚吗？'],
      ],
      question: '说话人希望纪要怎样表述会议结果？',
      options: [
        '全体已同意换供应商，手续尚未办妥',
        '大家对另询报价没有异议，更换一事未定',
        '审批人缺席，连询价也要重新表决',
      ],
      answer: 1,
      why: '“a bit of a stretch” 质疑纪要夸大了共识。没人反对的是 “asking for a second quote”，不能从缺席者的沉默推断大家已经批准更换。',
    },
  ],
  friend: [
    {
      level: 'A1',
      lines: [
        ["I'll bring some apples.", '我会带些苹果。'],
        ['Can you bring water for us?', '你能给大家带点水吗？'],
      ],
      question: '收到留言的人需要带什么？',
      options: ['水', '苹果', '苹果汁'],
      answer: 0,
      why: '“Can you bring water” 是请对方带水。“I’ll bring” 说的是留言的人自己带苹果。',
    },
    {
      level: 'A2',
      lines: [
        ["I'm at the park, but the main gate is closed.", '我到公园了，可是正门关着。'],
        ['Walk past the bus stop and turn left.', '走过公交车站再左转。'],
        ["I'll wait by the little bridge.", '我会在小桥旁边等你。'],
      ],
      question: '两人最后在哪里碰头？',
      options: ['公园正门', '公交车站', '小桥旁边'],
      answer: 2,
      why: '“wait by the little bridge” 才是碰头地点。“walk past the bus stop” 是走过车站，到了车站还要继续走。',
    },
    {
      level: 'B1',
      lines: [
        [
          "I know we planned to cycle to the beach on Saturday, but my bike's still at the repair shop.",
          '我知道咱们本来约好周六骑车去海边，可我的自行车还在维修店。',
        ],
        ["There's a direct bus from outside the library.", '图书馆外有一趟直达公交车。'],
        [
          'How about taking that and renting bikes when we get there?',
          '要不我们坐那趟车，到海边再租自行车？',
        ],
      ],
      question: '朋友建议怎样调整周六的计划？',
      options: [
        '先在图书馆租车，再骑到海边',
        '先坐公交去海边，到那儿再租车',
        '等自行车修好以后再约时间',
      ],
      answer: 1,
      why: '“taking that” 指乘前面说的直达公交车。“when we get there” 说明到了海边才租车，图书馆只是上车地点。',
    },
    {
      level: 'B2',
      lines: [
        [
          "That place you picked for dinner looks lovely, and any other week I'd be the first to say yes.",
          '你选的那家餐厅看起来真不错，换个星期我肯定第一个答应。',
        ],
        [
          "I've just had to replace my glasses, though, so I'm watching what I spend until payday.",
          '不过我刚换了眼镜，发工资前得省着点花。',
        ],
        [
          'If everyone else is set on going, I could always catch up with you over coffee afterwards.',
          '要是其他人都打定主意要去，我可以等你们吃完再来一起喝咖啡聊聊。',
        ],
      ],
      question: '如果大家仍去原定餐厅，朋友倾向于怎么安排？',
      options: ['不参加晚餐，饭后再来见大家', '照常参加晚餐，只点一杯咖啡', '希望大家改到发工资后再聚'],
      answer: 0,
      why: '“watching what I spend” 说明最近要控制开销。“afterwards” 把喝咖啡放在晚餐之后，排除了坐在餐厅里只点咖啡的理解。',
    },
    {
      level: 'C1',
      lines: [
        [
          'I know you meant well when you put my name down for the open mic.',
          '我知道你替我报名参加开放麦是一片好意。',
        ],
        [
          "It's not the thought of singing in front of strangers that bothers me.",
          '让我为难的倒不是要在陌生人面前唱歌。',
        ],
        [
          'I quite like turning up with my guitar and seeing how the evening unfolds.',
          '我挺喜欢带着吉他到场，看看当晚气氛如何再说。',
        ],
        [
          "Once I'm on the bill, though, I feel I'm letting people down if I decide to sit it out.",
          '可一旦上了演出名单，我要是决定不上台，就会觉得辜负了大家。',
        ],
      ],
      question: '下次再有开放麦，朋友怎样做最符合说话人的心意？',
      options: [
        '提前报名，安排一场只有熟人的演出',
        '替说话人保留名额，保证最后一个上台',
        '邀请说话人到场，让对方临时决定是否唱歌',
      ],
      answer: 2,
      why: '“seeing how the evening unfolds” 表明想保留临场决定的自由。“on the bill” 指列入演出名单，压力来自事先承诺，换成熟人观众也无济于事。',
    },
  ],
  hotel: [
    {
      level: 'A1',
      lines: [
        ["Here's your room key.", '这是您的房卡。'],
        ['The lift is on your left, next to the stairs.', '电梯在您左边，就在楼梯旁边。'],
      ],
      question: '电梯在哪儿？',
      options: ['右手边，楼梯旁', '左手边，大门旁', '左手边，楼梯旁'],
      answer: 2,
      why: '“on your left” 指左边，“next to the stairs” 指紧挨楼梯。第二项方向正确，旁边的地标却错了。',
    },
    {
      level: 'A2',
      lines: [
        ['Breakfast starts at seven in the dining room.', '餐厅七点开始供应早餐。'],
        [
          "If you're leaving earlier, we can pack a breakfast for you.",
          '如果您走得更早，我们可以给您打包一份早餐。',
        ],
        ['Just let the front desk know tonight.', '只要今晚告诉前台一声就行。'],
      ],
      question: '明早六点就要离店，想带份早餐该怎么做？',
      options: ['明早六点去餐厅点餐', '今晚提前通知前台', '明早七点再联系前台'],
      answer: 1,
      why: '“let the front desk know tonight” 指今晚就要告知前台。七点是餐厅开始供应早餐的时间，赶不上六点离店。',
    },
    {
      level: 'B1',
      lines: [
        ["I'm sorry about the noise from the street.", '很抱歉街上的噪声打扰了您。'],
        [
          "We have a quieter room facing the garden, but it won't be ready until three.",
          '我们有一间面向花园、比较安静的房间，不过要到三点才能准备好。',
        ],
        [
          "You can keep your current room until then, and we'll move your bags for you.",
          '在那之前您可以继续使用现在的房间，我们会帮您搬行李。',
        ],
      ],
      question: '想换到花园房的客人，三点前可以怎么安排？',
      options: ['马上退掉原房，去大堂等候', '先把行李搬进花园房再离开', '留在原房，之后由酒店搬行李'],
      answer: 2,
      why: '“keep your current room until then” 允许客人一直使用原房到三点。“we’ll move your bags” 说明酒店会搬行李，客人无需提前搬。',
    },
    {
      level: 'B2',
      lines: [
        [
          'You may notice an extra hundred dollars on your banking app when you check in.',
          '办理入住时，您可能会在银行应用里看到一笔额外的一百美元。',
        ],
        [
          "That's a temporary hold in case you charge anything to the room during your stay.",
          '这是一笔临时预授权，以备您住宿期间有消费记在房账上。',
        ],
        [
          "We'll release it when you check out, although it can take your bank a few days to make the funds available again.",
          '退房时我们就会解除预授权，不过银行可能还需要几天才能让这笔钱恢复可用。',
        ],
      ],
      question: '客人没有额外消费，退房当天这笔钱却仍不可用，最可能是什么原因？',
      options: [
        '银行还在处理已解除的预授权',
        '酒店在退房后才开始冻结这笔钱',
        '酒店把这笔钱当作固定服务费收走了',
      ],
      answer: 0,
      why: '“release it when you check out” 说明酒店退房时就解除冻结。“take your bank a few days” 指银行处理还要时间，并非酒店刚开始冻结或实际扣款。',
    },
    {
      level: 'C1',
      lines: [
        [
          "I can certainly make a note that you'd prefer adjoining rooms.",
          '我当然可以备注，您希望安排相邻的房间。',
        ],
        [
          "What I wouldn't want you to assume is that you'd be able to get from one to the other without stepping into the corridor.",
          '但我不希望您因此以为，不用走到走廊就能从一个房间进入另一个房间。',
        ],
        [
          "For that, you'd need to book a connecting pair, and the only ones we have left overlook the loading bay.",
          '要做到这一点，您需要预订内部有门相通的两间房，而仅剩的这类房间都朝向装卸区。',
        ],
      ],
      question: '如果一家人坚持不经过走廊就能在两间房之间走动，必须接受什么条件？',
      options: [
        '只需备注房间相邻，入住时就能保证互通',
        '预订内部相通的房间，并接受朝向装卸区',
        '预订朝向装卸区的任意两间相邻房间',
      ],
      answer: 1,
      why: '这里的 “adjoining” 只表示位置相邻，内部互通要订 “a connecting pair”。余下的连通房都朝向装卸区，但朝向相同的房间未必互通。',
    },
  ],
  interview: [
    {
      level: 'A1',
      lines: [
        ['My name is Anna.', '我叫安娜。'],
        ['I work in a shop near the station.', '我在车站附近的一家商店工作。'],
      ],
      question: '安娜在哪里工作？',
      options: ['车站里', '车站附近的商店', '学校旁的商店'],
      answer: 1,
      why: '“in a shop” 说明工作地点是商店。“near the station” 表示靠近车站，和在车站里工作有区别。',
    },
    {
      level: 'A2',
      lines: [
        ['Thanks for sending your résumé and photo.', '谢谢你发来简历和照片。'],
        ["You don't need to print them.", '这两样都不用打印。'],
        [
          'Please bring a photo ID so you can get into the building.',
          '请带上带照片的身份证件，进楼时要用。',
        ],
      ],
      question: '面试当天要带什么才能进楼？',
      options: ['带照片的身份证件', '一张打印好的照片', '打印好的简历'],
      answer: 0,
      why: '“photo ID” 是带照片的身份证件。一张普通照片不算证件，前面提到的照片和简历都不用打印。',
    },
    {
      level: 'B1',
      lines: [
        [
          'When I joined the support team, customers often called twice about the same problem.',
          '我刚加入客服团队时，顾客常为同一个问题打两次电话。',
        ],
        [
          'I started sending a short email after each call to explain the next step.',
          '于是我开始在每次通话后发一封简短邮件，说明下一步怎么办。',
        ],
        [
          'Within a month, repeat calls had fallen by a third.',
          '不到一个月，重复来电就减少了三分之一。',
        ],
      ],
      question: '这位应聘者改进工作后，具体有什么变化？',
      options: [
        '每次通话的时长缩短了三分之一',
        '重复来电的数量减少了三分之一',
        '重复来电的数量只剩原来的三分之一',
      ],
      answer: 1,
      why: '“repeat calls” 是重复来电。“fallen by a third” 表示减少三分之一，还剩约三分之二。若只剩三分之一，会说 “fallen to a third”。',
    },
    {
      level: 'B2',
      lines: [
        [
          'My first instinct was to hire another designer because we were missing deadlines almost every week.',
          '我们几乎每周都赶不上截止日期，我的第一反应是再招一名设计师。',
        ],
        [
          "When I looked at the schedule, though, I found that finished designs were sitting in managers' inboxes for days.",
          '不过我查看进度表后发现，完成的设计稿会在经理们的收件箱里搁上好几天。',
        ],
        [
          'So I set up a daily review slot, and we caught up without adding anyone to the team.',
          '于是我每天安排一个固定时段审稿，团队没有增员就赶上了进度。',
        ],
      ],
      question: '这位应聘者最终怎样解决了项目延期的问题？',
      options: ['招聘设计师分担工作', '要求设计师提前几天交稿', '每天固定时间审核已完成的设计'],
      answer: 2,
      why: '“My first instinct” 只是第一反应。成稿积压在经理邮箱里，真正采取的措施是 “a daily review slot”，也就是每天固定时间审稿。',
    },
    {
      level: 'C1',
      lines: [
        [
          'When I took over, I was rather proud of how rarely the team needed to escalate anything.',
          '我刚接手时，还挺自豪团队几乎不用把问题上报。',
        ],
        [
          "It took a near miss on a major account to make me wonder what I wasn't hearing.",
          '直到一个重要客户险些出事，我才开始琢磨，有哪些情况我根本没听说。',
        ],
        [
          'These days, if someone flags a risk early and it comes to nothing, I make a point of thanking them in front of the team.',
          '现在，如果有人及早指出风险，即使最后虚惊一场，我也会特意当着全组的面感谢对方。',
        ],
      ],
      question: '这位管理者现在公开表扬员工，主要想改变团队的哪种习惯？',
      options: [
        '等有把握确实会出问题了才上报',
        '一发现小问题就把处理责任推给上级',
        '只在风险解除后才向客户说明情况',
      ],
      answer: 0,
      why: '“flags a risk early” 强调及早提醒，“it comes to nothing” 表示担忧最后没有成真。连虚惊一场也值得肯定，说明他想降低员工对误报的顾虑，并未要求减少上报。',
    },
  ],
  free: [
    {
      level: 'A1',
      lines: [
        ['I like reading on the train.', '我喜欢在火车上看书。'],
        ['At home, I listen to music.', '在家时，我听音乐。'],
      ],
      question: '说话人在火车上做什么？',
      options: ['看书', '听音乐', '睡觉'],
      answer: 0,
      why: '“reading on the train” 指在火车上看书。“At home” 切换了地点，听音乐是在家里。',
    },
    {
      level: 'A2',
      lines: [
        ['I wanted to learn the guitar, but the class was full.', '我想学吉他，可是班已经满了。'],
        ['My sister plays the piano, so I tried that too.', '我姐姐弹钢琴，所以我也试了一下。'],
        ['In the end, I joined a singing group.', '最后我加入了一个歌唱小组。'],
      ],
      question: '说话人最后参加了什么活动？',
      options: ['学吉他', '上钢琴课', '集体唱歌'],
      answer: 2,
      why: '“In the end” 引出最终选择 “a singing group”。钢琴只是试过，吉他班则已经满员。',
    },
    {
      level: 'B1',
      lines: [
        [
          "I used to stop reading every time I saw a word I didn't know.",
          '以前我每遇到一个不认识的词就会停下来看。',
        ],
        ['Now I mark it with a pencil and finish the page.', '现在我会用铅笔做个记号，先读完这一页。'],
        [
          "I only look it up if I still can't guess the meaning by then.",
          '到那时如果还是猜不出意思，我才会查这个词。',
        ],
      ],
      question: '说话人现在遇到生词时通常怎么做？',
      options: [
        '先标记并读完这页，仍猜不出才查',
        '立刻停下来，把词义写在书上',
        '每页读完后查出所有标记词的意思',
      ],
      answer: 0,
      why: '“used to” 说的是过去的做法。现在先读完这页，“only … if” 限定了查词条件，并非所有标记过的词都要查。',
    },
    {
      level: 'B2',
      lines: [
        [
          'I nearly gave up on the pottery course after the first week because every bowl I made came out crooked.',
          '上完第一周的陶艺课我差点就放弃了，因为我做出来的碗个个都是歪的。',
        ],
        [
          "Then the teacher brought in a shelf's worth of her own early attempts.",
          '后来老师把自己早年做的作品带来了，足足能摆满一架子。',
        ],
        [
          "Seeing that she'd once struggled with exactly the same thing did more for me than another demonstration ever could.",
          '看到她以前也为完全相同的问题犯过难，比老师再示范一次对我帮助大多了。',
        ],
      ],
      question: '老师带来早期作品，为什么对说话人帮助很大？',
      options: [
        '作品展示了一种以前没见过的做碗技巧',
        '让说话人知道老师起初也遇到过同样的困难',
        '证明老师现在做的每个碗都是完美的',
      ],
      answer: 1,
      why: '“she’d once struggled with exactly the same thing” 说明老师也曾卡在同一步。说话人获得的是鼓励，最后一句还特意把这份帮助和技术示范作了比较。',
    },
    {
      level: 'C1',
      lines: [
        [
          "The library's new booking system has certainly cut the time it takes to get a desk, at least for those of us who use it.",
          '图书馆的新预约系统确实缩短了找座位的时间，至少对我们这些使用系统的人来说是这样。',
        ],
        [
          "What the survey doesn't capture is how many people took one look at the registration form and went elsewhere.",
          '调查没能反映的是，有多少人看了一眼注册表就转去了别处。',
        ],
        [
          "I'd hesitate to call the library more accessible on the strength of shorter queues alone.",
          '仅凭排队时间缩短，我还不敢说图书馆让更多人用起来方便了。',
        ],
      ],
      question: '说话人认为，要判断图书馆是否更方便使用，还缺少哪类信息？',
      options: [
        '已预约读者入座前平均要等多久',
        '已预约读者对座位舒适度的评价',
        '有多少人因注册流程而放弃使用',
      ],
      answer: 2,
      why: '“at least for those of us who use it” 限定了结论的适用人群。排队时间只反映已使用系统者的体验，调查漏掉了看过注册表就 “went elsewhere” 的人。',
    },
  ],
  // A2 and B2 use two voices. B1 through C1 follow the same conference presentation.
  conference: [
    {
      level: 'A1',
      lines: [
        ['The first talk starts at nine.', '第一场报告九点开始。'],
        ['Your program says Room Five.', '你手里的会议日程上写的是五号会议室。'],
        ["But it's in Room Two now, right by the elevators.", '不过现在改在二号会议室了，就在电梯旁。'],
      ],
      question: '要听第一场报告，现在应该去哪个会议室？',
      options: ['五号会议室', '二号会议室', '九号会议室'],
      answer: 1,
      why: '听到 “But” 要留意变动。“Room Two now” 是新地点，日程上印的是旧地点。开头的 “at nine” 指开始时间。',
    },
    {
      level: 'A2',
      lines: [
        ['Hi, would you like me to walk you through my poster?', '你好，需要我给你讲讲这张学术海报吗？'],
        ["I'd love that, but I've got a talk in five minutes.", '我很想听，不过我五分钟后有场报告。'],
        ['Could I come back after lunch?', '我能午饭后再来吗？'],
        ["Sure, I'll be here until three.", '当然可以，我会在这儿待到下午三点。'],
      ],
      question: '参会者想怎么安排这次海报交流？',
      options: ['请作者现在用五分钟讲完', '约作者三点以后再讲', '午饭后再来听作者讲解'],
      answer: 2,
      why: "“walk you through” 是带你逐步了解。“I'd love that, but” 后面说的是时间冲突，真正的提议在 “come back after lunch”。“until three” 是作者在场的截止时间。",
    },
    {
      level: 'B1',
      lines: [
        ["Let's take a look at the graph on the left.", '我们来看左边这张图。'],
        [
          'After everyone studied the same list of words, we gave one group a practice quiz.',
          '所有人都学完同一份单词表后，我们让其中一组做了一次练习测验。',
        ],
        ['The other group read the list again.', '另一组把单词表又读了一遍。'],
        [
          'On the test that afternoon, the two groups did about the same.',
          '当天下午测试时，两组的表现差不多。',
        ],
        [
          'A week later, though, the students who took the quiz remembered twice as many words.',
          '但一周后，做过练习测验的学生记住的单词数是重读组的两倍。',
        ],
      ],
      question: '报告人说，两组的测试结果是怎样变化的？',
      options: [
        '当天下午表现接近，一周后测验组记住的词更多',
        '当天下午测验组领先，一周后两组表现接近',
        '当天下午表现接近，一周后重读组记住的词更多',
      ],
      answer: 0,
      why: '“about the same” 说的是当天下午。注意插在句中的 “though”，转折后的 “twice as many words” 指一周后测验组记住的词数是重读组的两倍。',
    },
    {
      level: 'B2',
      lines: [
        ['Could you go back one slide?', '能请您退回上一张幻灯片吗？'],
        [
          "I'm wondering if the quiz group just had more time with the material.",
          '我想问一下，测验组会不会只是有更多时间接触学习材料？',
        ],
        [
          "That's a fair question, and I should've made this clearer.",
          '这个问题问得好，我刚才应该讲得更清楚些。',
        ],
        ['Both groups got ten minutes in all.', '两组各自的总时长都是十分钟。'],
        [
          'The five minutes we set aside for the quiz came out of those ten.',
          '我们留给练习测验的五分钟是从那十分钟里划出来的。',
        ],
      ],
      question: '听众担心测验组多了学习时间，报告人是怎样回应的？',
      options: [
        '测验组学了十分钟，另外用了五分钟做测验',
        '两组总共各有十分钟，测验时间已计入其中',
        '两组都只学了五分钟，其余时间都用来做测验',
      ],
      answer: 1,
      why: "“I'm wondering if” 引出听众的猜想。报告人先用 “in all” 强调总时长，再用 “came out of those ten” 说明测验占用的是原有十分钟中的五分钟。",
    },
    {
      level: 'C1',
      lines: [
        ["Now, there's one caveat worth flagging.", '这里有一点局限值得特别说明。'],
        [
          "By the time we ran the follow-up, we'd lost nearly a third of the students in the group that reread the list.",
          '到做追踪测试时，重读单词表的那组已有近三分之一的学生没再参加。',
        ],
        [
          "The ones who didn't come back had done particularly well on the first test.",
          '恰恰是那些没回来的人，在第一次测试中表现特别好。',
        ],
        [
          'So the gap you saw on that last slide may have more to do with who stuck around than with how they studied.',
          '所以上一张幻灯片里的差距，可能更多取决于哪些人留了下来，学习方式的影响反倒没那么大。',
        ],
        [
          "For now, I'd take that twofold difference with a grain of salt.",
          '就目前而言，我会对这个两倍的差距持保留态度。',
        ],
      ],
      question: '报告人为什么谨慎看待追踪测试中两组的差距？',
      options: [
        '两组人数都减少了，因此任何组间比较都失去了意义',
        '首测分数高的人更愿意留下，可能抬高了重读组的成绩',
        '重读组首测表现好的学生缺席，可能放大了测验组的优势',
      ],
      answer: 2,
      why: "把 “didn't come back” 和 “particularly well” 连起来听。重读组缺席者原本表现突出，留下来的人可能拉低组内平均分。“with a grain of salt” 表示对差距的大小有所保留。",
    },
  ],
};
