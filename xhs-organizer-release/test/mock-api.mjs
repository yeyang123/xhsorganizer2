import { createServer } from "node:http";

// Mock API 服务 - 模拟 OpenAI 兼容接口
// 返回固定的分类方案，用于测试 ai-classify.mjs

const PORT = 8788;

const mockAlbums = [
  { name: "美食探店", desc: "餐厅、食谱、美食制作。", kws: ["美食","探店","餐厅","食谱","做法","烤","烘焙","好吃"] },
  { name: "旅行攻略", desc: "旅行、游记、景点、出行。", kws: ["旅行","旅游","攻略","游记","景点","出游","打卡"] },
  { name: "读书学习", desc: "书单、课程、读书、技能成长。", kws: ["书单","读书","课程","学习","技能","成长"] },
  { name: "生活杂项", desc: "未分类内容。", kws: [] },
];

const server = createServer((req, res) => {
  if (req.method === "POST" && req.url === "/v1/chat/completions") {
    const body = JSON.stringify({
      id: "mock-" + Date.now(),
      choices: [
        {
          message: {
            role: "assistant",
            content: JSON.stringify(mockAlbums),
          },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(body);
    console.log(`[mock-api] responded with ${mockAlbums.length} albums`);
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

server.listen(PORT, () => {
  console.log(`[mock-api] 服务已启动: http://localhost:${PORT}`);
});
