export interface SellerStats {
  earned: number;
  earnedAtLeast?: boolean;
  orders: number;
  rehires: number;
  rating: number;
}

export interface SellerService {
  id: string;
  title: string;
  description: string;
  price: number;
  priceUnit?: string;
  thumb: string;
  sold: number;
  rating: number;
  reviewCount: number;
}

export type SellerPost =
  | {
      kind: 'photo';
      id: string;
      src: string;
      ratio?: string | number;
      price?: number;
      video?: boolean;
    }
  | {
      kind: 'article';
      id: string;
      cover: string;
      title: string;
      excerpt: string;
      readMinutes: number;
    }
  | {
      kind: 'audio';
      id: string;
      cover: string;
    };

export interface SellerReviewItem {
  id: string;
  score: number;
  text: string;
  images?: string[];
  author: {
    name: string;
    avatar: string;
  };
  serviceId?: string;
  date: string;
}

export interface SellerReviews {
  score: number;
  total: number;
  dimensions: {
    responseSpeed: number;
    serviceQuality: number;
    skill: number;
    value: number;
  };
  summary: string[];
  items: SellerReviewItem[];
}

export interface SellerAbout {
  experience?: {
    id: string;
    logo?: string;
    role: string;
    company: string;
    start: string;
    end: string | null;
    summary?: string;
  }[];
  education?: {
    id: string;
    logo?: string;
    school: string;
    degree: string;
    field?: string;
    start?: string;
    end?: string | null;
  }[];
  skills?: string[];
  certificates?: { id: string; logo?: string; title: string; issued: string; issuer: string }[];
  languages?: { id: string; name: string; level: string }[];
  awards?: string[];
}

export interface SellerProfile {
  id: string;
  label: string;
  name: string;
  handle: string;
  followers: number;
  followersPlus?: boolean;
  bio: string;
  location: string;
  avatar: string;
  cover: string;
  tags: string[];
  stats: SellerStats;
  services: SellerService[];
  posts: SellerPost[];
  reviews: SellerReviews;
  about: SellerAbout;
}

export const SHOWCASE_SELLERS: SellerProfile[] = [
  {
    "id": "sound-composer",
    "label": "Sound Composer",
    "name": "Chapavich Temnitikul",
    "handle": "@phil_wc",
    "followers": 142000,
    "bio": "Film composer with six Best Original Score awards, scoring features, series and documentaries across Thailand and Asia.",
    "location": "Bangkok, Thailand",
    "avatar": "/selling/sellers/sound-composer/avatar.jpg",
    "cover": "/selling/sellers/sound-composer/cover.jpg",
    "tags": [
      "Film Scoring",
      "Original Soundtrack",
      "Sound Design"
    ],
    "stats": {
      "earned": 5000000,
      "earnedAtLeast": true,
      "orders": 104,
      "rehires": 45,
      "rating": 4.8
    },
    "services": [
      {
        "id": "short-film-scoring",
        "title": "Custom Short Film & Commercial Scoring",
        "description": "Original music written to picture, delivered as stems.",
        "price": 15000,
        "thumb": "/selling/sellers/sound-composer/service-scoring.jpg",
        "sold": 18,
        "rating": 4.8,
        "reviewCount": 14
      },
      {
        "id": "feature-score",
        "title": "Feature Film / Series Original Score & Sound Design",
        "description": "Score, sound design and final mix for long-form work, with live orchestra when the picture calls for it.",
        "price": 500000,
        "thumb": "/selling/sellers/sound-composer/service-feature.jpg",
        "sold": 12,
        "rating": 5,
        "reviewCount": 10
      },
      {
        "id": "soundtrack-release",
        "title": "Original Soundtrack & Ambient Music Production",
        "description": "Album-ready soundtrack and ambient tracks, produced and released to Spotify, Apple Music and more.",
        "price": 20000,
        "thumb": "/selling/sellers/sound-composer/service-ost.jpg",
        "sold": 7,
        "rating": 4.9,
        "reviewCount": 6
      }
    ],
    "posts": [
      {
        "kind": "photo",
        "id": "you-me-me",
        "src": "/selling/sellers/sound-composer/post-you-me-me.jpg",
        "ratio": "17 / 24"
      },
      {
        "kind": "photo",
        "id": "maynila",
        "src": "/selling/sellers/sound-composer/post-maynila.jpg",
        "ratio": "2 / 3"
      },
      {
        "kind": "photo",
        "id": "orchestra",
        "src": "/selling/sellers/sound-composer/post-orchestra.jpg",
        "ratio": "3 / 2"
      },
      {
        "kind": "audio",
        "id": "showreel",
        "cover": "/selling/sellers/sound-composer/cover.jpg"
      }
    ],
    "reviews": {
      "score": 4.8,
      "total": 30,
      "dimensions": {
        "responseSpeed": 4.8,
        "serviceQuality": 4.8,
        "skill": 4.9,
        "value": 4.7
      },
      "summary": [
        "Phil’s score completely elevated our film — he captured the exact emotional depth and vision we needed.",
        "Super professional workflow and world-class mixing quality.",
        "He delivered a cinematic experience that exceeded all our expectations."
      ],
      "items": [
        {
          "id": "r1",
          "score": 5,
          "text": "Exceptional storytelling through sound; his compositions bring scenes to life flawlessly.",
          "images": [
            "/selling/sellers/sound-composer/post-orchestra.jpg"
          ],
          "author": {
            "name": "Sorawit K.",
            "avatar": "/selling/sellers/reviewers/r11.jpg"
          },
          "serviceId": "feature-score",
          "date": "2026-09-04"
        },
        {
          "id": "r2",
          "score": 4.5,
          "text": "Outstanding sound design and orchestration techniques.",
          "images": [],
          "author": {
            "name": "Kanyarat L.",
            "avatar": "/selling/sellers/reviewers/r12.jpg"
          },
          "serviceId": "short-film-scoring",
          "date": "2026-08-21"
        },
        {
          "id": "r3",
          "score": 5,
          "text": "The soundtrack release was handled end to end, from stems to streaming platforms, without us lifting a finger.",
          "images": [
            "/selling/sellers/sound-composer/post-spotify.jpg"
          ],
          "author": {
            "name": "Chutima K.",
            "avatar": "/selling/sellers/reviewers/r1.jpg"
          },
          "serviceId": "soundtrack-release",
          "date": "2026-08-02"
        }
      ]
    },
    "about": {
      "experience": [
        {
          "id": "film-composer",
          "role": "Film Composer & Sound Designer",
          "company": "Freelance · feature films, series & documentaries",
          "start": "2012-01",
          "end": null,
          "summary": "Scores for over twenty features and series across Thailand and Asia, selected for Cannes, Berlinale, BFI London, Busan and Hong Kong."
        },
        {
          "id": "phil-wc",
          "role": "Ambient & Experimental Music Producer",
          "company": "phil_wc · artist project",
          "start": "2015-01",
          "end": null,
          "summary": "Releases on Spotify, Apple Music and Tidal, drawing on EDM, progressive and avant-garde influences."
        }
      ],
      "education": [
        {
          "id": "ucla",
          "school": "UCLA Extension, USA",
          "degree": "Film Scoring"
        },
        {
          "id": "rangsit",
          "school": "Rangsit University, Thailand",
          "degree": "Bachelor’s Degree in Music Composition"
        },
        {
          "id": "filmsound-hamburg",
          "school": "FilmSoundHamburg, Germany",
          "degree": "Film Scoring and Sound Design Workshop (scholarship)",
          "field": "with Jan A. P. Kaczmarek and James Mather",
          "start": "2012-01",
          "end": "2012-12"
        }
      ],
      "skills": [
        "Film Scoring & Original Soundtracks",
        "Orchestral Composition",
        "Sound Design",
        "Ambient & Experimental Music"
      ],
      "languages": [
        {
          "id": "th",
          "name": "Thai",
          "level": "Native or bilingual proficiency"
        },
        {
          "id": "en",
          "name": "English",
          "level": "Professional working proficiency"
        }
      ],
      "awards": [
        "Best Original Score — You & Me & Me, Suphannahong National Film Awards (2024)",
        "Best Original Score — Mother Gamer, Thai Film Director Awards (2021)",
        "Best Original Score — Malila The Farewell Flower, Starpics Thai Film Awards (2019)",
        "Best Original Score — Malila The Farewell Flower, Bangkok Critics Assembly (2019)",
        "Best Original Score — The Blue Hour, Starpics Thai Film Awards (2016)",
        "Best Original Score — The Blue Hour, Bangkok Critics Assembly (2016)",
        "IDA Documentary Awards nominee — Hope Frozen (2020)"
      ]
    }
  },
  {
    "id": "photographer",
    "label": "Photographer",
    "name": "Karn Kraipasit",
    "handle": "@karn_kraipasit",
    "followers": 48000,
    "bio": "Creative / Social Media / Production House / Website / KOL / Event",
    "location": "Bangkok, Thailand",
    "avatar": "/selling/sellers/photographer/avatar.jpg",
    "cover": "/selling/sellers/photographer/cover.jpg",
    "tags": [
      "Photography",
      "Production House",
      "Social Media"
    ],
    "stats": {
      "earned": 4200000,
      "orders": 96,
      "rehires": 38,
      "rating": 4.9
    },
    "services": [
      {
        "id": "commercial-shoot",
        "title": "Commercial & Product Photography",
        "description": "Studio or on-location shoots for brands, food and products, retouched and ready for ads.",
        "price": 35000,
        "thumb": "/selling/sellers/photographer/post-ysl.jpg",
        "sold": 24,
        "rating": 4.9,
        "reviewCount": 18
      },
      {
        "id": "fashion-shoot",
        "title": "Fashion & Lookbook Shoot",
        "description": "Editorial-style fashion photography with creative direction, styling and a full production crew.",
        "price": 45000,
        "thumb": "/selling/sellers/photographer/post-strawberry.jpg",
        "sold": 9,
        "rating": 5,
        "reviewCount": 7
      },
      {
        "id": "event-content",
        "title": "Event & Social Media Content",
        "description": "Photo and short-form video coverage for events and KOL campaigns, delivered same week.",
        "price": 18000,
        "priceUnit": "day",
        "thumb": "/selling/sellers/photographer/post-football.jpg",
        "sold": 31,
        "rating": 4.8,
        "reviewCount": 22
      }
    ],
    "posts": [
      {
        "kind": "photo",
        "id": "strawberry",
        "src": "/selling/sellers/photographer/service-strawberry.jpg",
        "ratio": "5 / 7"
      },
      {
        "kind": "photo",
        "id": "tuna",
        "src": "/selling/sellers/photographer/post-tuna.jpg",
        "ratio": "5 / 7"
      },
      {
        "kind": "photo",
        "id": "football",
        "src": "/selling/sellers/photographer/post-football.jpg",
        "ratio": "5 / 3"
      },
      {
        "kind": "photo",
        "id": "tuna-cut",
        "src": "/selling/sellers/photographer/post-tuna-cut.jpg",
        "ratio": "3 / 4"
      },
      {
        "kind": "photo",
        "id": "runway",
        "src": "/selling/sellers/photographer/post-runway.jpg",
        "ratio": "5 / 7"
      },
      {
        "kind": "photo",
        "id": "loreal",
        "src": "/selling/sellers/photographer/post-loreal.jpg",
        "ratio": "5 / 7"
      }
    ],
    "reviews": {
      "score": 4.9,
      "total": 47,
      "dimensions": {
        "responseSpeed": 4.9,
        "serviceQuality": 4.9,
        "skill": 5,
        "value": 4.8
      },
      "summary": [
        "A distinct visual style that makes every campaign feel premium",
        "Full production handled end to end, from concept to final retouch"
      ],
      "items": [
        {
          "id": "r1",
          "score": 5,
          "text": "The product shots looked like a magazine spread. Our conversion on the launch page went up right away.",
          "images": [
            "/selling/sellers/photographer/post-tuna-cut.jpg"
          ],
          "author": {
            "name": "Thanakrit P.",
            "avatar": "/selling/sellers/reviewers/r10.jpg"
          },
          "serviceId": "commercial-shoot",
          "date": "2026-09-04"
        },
        {
          "id": "r2",
          "score": 4.5,
          "text": "Creative direction, styling and crew all in one team. The lookbook came out exactly as we imagined.",
          "images": [
            "/selling/sellers/photographer/post-loreal.jpg",
            "/selling/sellers/photographer/post-runway.jpg"
          ],
          "author": {
            "name": "Sorawit K.",
            "avatar": "/selling/sellers/reviewers/r11.jpg"
          },
          "serviceId": "fashion-shoot",
          "date": "2026-08-21"
        },
        {
          "id": "r3",
          "score": 5,
          "text": "Covered our two-day event and had social clips ready the next morning. Super professional.",
          "images": [],
          "author": {
            "name": "Kanyarat L.",
            "avatar": "/selling/sellers/reviewers/r12.jpg"
          },
          "serviceId": "event-content",
          "date": "2026-08-02"
        }
      ]
    },
    "about": {
      "experience": [
        {
          "id": "dopeeyes",
          "logo": "/selling/sellers/photographer/avatar.jpg",
          "role": "Founder & Lead Photographer",
          "company": "Karn Kraipasit",
          "start": "2019-03",
          "end": null,
          "summary": "Production house for commercial, fashion and food photography, social media content, KOL campaigns and event coverage."
        },
        {
          "id": "freelance",
          "role": "Freelance Photographer",
          "company": "Self-employed",
          "start": "2015-06",
          "end": "2019-02"
        }
      ],
      "education": [],
      "skills": [
        "Commercial Photography",
        "Fashion & Editorial",
        "Food & Product",
        "Video Production",
        "Social Media Content"
      ]
    }
  },
  {
    "id": "video-editor",
    "label": "Video Editor",
    "name": "Pannatorn Manobal",
    "handle": "@BankEditor",
    "followers": 36000,
    "bio": "VTR, Music Video, Aftermovie, Short film, Trailer, Teaser, Reels",
    "location": "Bangkok, Thailand",
    "avatar": "/selling/sellers/video-editor/avatar.jpg",
    "cover": "/selling/sellers/video-editor/cover.jpg",
    "tags": [
      "Music Video",
      "Aftermovie",
      "Short Film"
    ],
    "stats": {
      "earned": 4200000,
      "orders": 96,
      "rehires": 38,
      "rating": 4.9
    },
    "services": [
      {
        "id": "shorts-edit",
        "title": "Fashion/commercial shorts edit",
        "description": "Punchy vertical cuts for Reels, TikTok and campaign teasers, graded and sound-designed.",
        "price": 13000,
        "thumb": "/selling/sellers/video-editor/service-eye.jpg",
        "sold": 24,
        "rating": 4.9,
        "reviewCount": 18
      },
      {
        "id": "cinematic-edit",
        "title": "Cinematic vdo edit",
        "description": "Music videos, aftermovies, trailers and short films edited from rushes to final master.",
        "price": 25000,
        "thumb": "/selling/sellers/video-editor/post-neon-smile.jpg",
        "sold": 9,
        "rating": 5,
        "reviewCount": 7
      }
    ],
    "posts": [
      {
        "kind": "photo",
        "id": "graffiti",
        "src": "/selling/sellers/video-editor/post-graffiti.jpg",
        "ratio": "2 / 1",
        "video": true
      },
      {
        "kind": "photo",
        "id": "chainmail",
        "src": "/selling/sellers/video-editor/post-chainmail.jpg",
        "ratio": "9 / 16",
        "video": true
      },
      {
        "kind": "photo",
        "id": "oym",
        "src": "/selling/sellers/video-editor/post-oym.jpg",
        "ratio": "9 / 16",
        "video": true
      },
      {
        "kind": "photo",
        "id": "neon-smile",
        "src": "/selling/sellers/video-editor/post-neon-smile.jpg",
        "ratio": "16 / 9",
        "video": true
      },
      {
        "kind": "photo",
        "id": "club",
        "src": "/selling/sellers/video-editor/post-club.jpg",
        "ratio": "3 / 5",
        "video": true
      }
    ],
    "reviews": {
      "score": 4.9,
      "total": 25,
      "dimensions": {
        "responseSpeed": 4.9,
        "serviceQuality": 4.9,
        "skill": 5,
        "value": 4.8
      },
      "summary": [
        "Bank finds the rhythm of the footage and cuts to the music like nobody else.",
        "Fast turnaround on shorts without losing the cinematic look."
      ],
      "items": [
        {
          "id": "r1",
          "score": 5,
          "text": "The aftermovie captured the whole night in ninety seconds. Our followers asked for the full version.",
          "images": [
            "/selling/sellers/video-editor/post-club.jpg"
          ],
          "author": {
            "name": "Thanakrit P.",
            "avatar": "/selling/sellers/reviewers/r10.jpg"
          },
          "serviceId": "cinematic-edit",
          "date": "2026-09-04"
        },
        {
          "id": "r2",
          "score": 4.5,
          "text": "Delivered a set of Reels the day after the shoot, each one graded and synced to the track.",
          "images": [
            "/selling/sellers/video-editor/post-oym.jpg"
          ],
          "author": {
            "name": "Sorawit K.",
            "avatar": "/selling/sellers/reviewers/r11.jpg"
          },
          "serviceId": "shorts-edit",
          "date": "2026-08-21"
        },
        {
          "id": "r3",
          "score": 5,
          "text": "The music video edit had real pacing and mood. We would book him again for the next release.",
          "images": [],
          "author": {
            "name": "Kanyarat L.",
            "avatar": "/selling/sellers/reviewers/r12.jpg"
          },
          "serviceId": "cinematic-edit",
          "date": "2026-08-02"
        }
      ]
    },
    "about": {
      "experience": [
        {
          "id": "freelance",
          "role": "Freelance Video Editor",
          "company": "Self-employed",
          "start": "2021-01",
          "end": null,
          "summary": "VTR, music videos, aftermovies, trailers, teasers and short-form content for brands, artists and event organisers."
        },
        {
          "id": "production-house",
          "role": "Junior Editor",
          "company": "Production house, Bangkok",
          "start": "2018-06",
          "end": "2020-12"
        }
      ],
      "education": [],
      "skills": [
        "Video Editing",
        "Color Grading",
        "Sound Design",
        "Motion Graphics",
        "Short-Form Content"
      ]
    }
  },
  {
    "id": "graphic-designer",
    "label": "Graphic Designer",
    "name": "Tae Rawiphan",
    "handle": "@Rawi",
    "followers": 142000,
    "bio": "Art Director / Graphic Designer / Packaging Design",
    "location": "Bangkok, Thailand",
    "avatar": "/selling/sellers/graphic-designer/avatar.jpg",
    "cover": "/selling/sellers/graphic-designer/cover.jpg",
    "tags": [
      "Graphic Design",
      "Illustration",
      "Branding"
    ],
    "stats": {
      "earned": 2800000,
      "orders": 88,
      "rehires": 5,
      "rating": 4.8
    },
    "services": [
      {
        "id": "illustration",
        "title": "Illustration",
        "description": "Create a custom illustration for your brand.",
        "price": 10000,
        "priceUnit": "day",
        "thumb": "/selling/sellers/graphic-designer/post-star-coffee.jpg",
        "sold": 9,
        "rating": 4.8,
        "reviewCount": 5
      },
      {
        "id": "graphic-design",
        "title": "Graphic Designer",
        "description": "Create a graphic design for your business social media.",
        "price": 10000,
        "priceUnit": "day",
        "thumb": "/selling/sellers/graphic-designer/post-hunq.jpg",
        "sold": 12,
        "rating": 4.9,
        "reviewCount": 5
      }
    ],
    "posts": [
      {
        "kind": "photo",
        "id": "star-coffee",
        "src": "/selling/sellers/graphic-designer/post-star-coffee.jpg",
        "ratio": "3 / 4",
        "price": 5000
      },
      {
        "kind": "photo",
        "id": "hunq",
        "src": "/selling/sellers/graphic-designer/post-hunq.jpg",
        "ratio": "1 / 1",
        "price": 5000
      },
      {
        "kind": "article",
        "id": "cine-cafe",
        "cover": "/selling/sellers/graphic-designer/post-cinecafe.jpg",
        "title": "Cine cafe",
        "excerpt": "Create unique, custom illustrations designed to enhance the atmosphere and visual identity of restaurants, cafes, and other hospitality spaces.",
        "readMinutes": 2
      },
      {
        "kind": "photo",
        "id": "nefertem",
        "src": "/selling/sellers/graphic-designer/post-nefertem.jpg",
        "ratio": "1 / 1"
      },
      {
        "kind": "photo",
        "id": "dream-team",
        "src": "/selling/sellers/graphic-designer/post-dream-team.jpg",
        "ratio": "3 / 4"
      },
      {
        "kind": "photo",
        "id": "fraction",
        "src": "/selling/sellers/graphic-designer/post-fraction.jpg",
        "ratio": "1 / 1"
      }
    ],
    "reviews": {
      "score": 4.8,
      "total": 20,
      "dimensions": {
        "responseSpeed": 4.8,
        "serviceQuality": 4.8,
        "skill": 4.9,
        "value": 4.7
      },
      "summary": [
        "Creative ideas that bring each brand’s story to life",
        "Outstanding illustration and layout work"
      ],
      "items": [
        {
          "id": "r1",
          "score": 5,
          "text": "Delivered excellent graphic design for our social media campaign",
          "images": [
            "/selling/sellers/graphic-designer/post-fraction.jpg"
          ],
          "author": {
            "name": "Nattaya S.",
            "avatar": "/selling/sellers/reviewers/r7.jpg"
          },
          "serviceId": "graphic-design",
          "date": "2026-09-04"
        },
        {
          "id": "r2",
          "score": 4.5,
          "text": "Really impressed with the illustration style and creative direction.",
          "images": [
            "/selling/sellers/graphic-designer/post-nefertem.jpg",
            "/selling/sellers/graphic-designer/post-dream-team.jpg"
          ],
          "author": {
            "name": "Thanawat R.",
            "avatar": "/selling/sellers/reviewers/r8.jpg"
          },
          "serviceId": "illustration",
          "date": "2026-08-21"
        },
        {
          "id": "r3",
          "score": 5,
          "text": "The design is so creative and professional",
          "images": [],
          "author": {
            "name": "Patcharapa W.",
            "avatar": "/selling/sellers/reviewers/r9.jpg"
          },
          "serviceId": "graphic-design",
          "date": "2026-08-02"
        }
      ]
    },
    "about": {
      "experience": [
        {
          "id": "fastwork",
          "logo": "/selling/sellers/ux-ui-designer/logo-fastwork.png",
          "role": "Lead Designer & Art Director",
          "company": "Fastwork.co",
          "start": "2026-01",
          "end": null
        },
        {
          "id": "buddybbb",
          "role": "Art Director",
          "company": "BuddyBBB",
          "start": "2024-04",
          "end": null
        },
        {
          "id": "supara",
          "logo": "/selling/sellers/graphic-designer/logo-supara.jpg",
          "role": "Art Director",
          "company": "Supara Group",
          "start": "2021-03",
          "end": "2021-10"
        },
        {
          "id": "sf",
          "logo": "/selling/sellers/graphic-designer/logo-sf.jpg",
          "role": "Brand Design Manager",
          "company": "SF Corporation",
          "start": "2019-10",
          "end": "2021-02"
        },
        {
          "id": "moonshot",
          "role": "Senior Graphic Designer",
          "company": "Moonshot Digital Co.,Ltd. (Rabbit Digital Group)",
          "start": "2017-10",
          "end": "2019-05"
        }
      ],
      "education": [
        {
          "id": "chula",
          "logo": "/selling/sellers/graphic-designer/logo-chula.jpg",
          "school": "Chulalongkorn University",
          "degree": "Bachelor of Fine and Applied Arts",
          "field": "Communication Design",
          "start": "2018-08",
          "end": "2019-05"
        }
      ],
      "skills": [
        "Graphic Design",
        "Branding",
        "Social Media Design",
        "Illustration"
      ]
    }
  },
  {
    "id": "ai-automation",
    "label": "AI Automation",
    "name": "JOB AGICAFET",
    "handle": "@Jobagicafet",
    "followers": 99,
    "bio": "AI Agents that get work done.",
    "location": "Bangkok, Thailand",
    "avatar": "/selling/sellers/ai-automation/avatar.jpg",
    "cover": "/selling/sellers/ai-automation/cover.jpg",
    "tags": [
      "AI Agents",
      "Automation",
      "LLM",
      "Chatbots"
    ],
    "stats": {
      "earned": 25000000,
      "orders": 100,
      "rehires": 10,
      "rating": 4.9
    },
    "services": [
      {
        "id": "ai-automation-setup",
        "title": "AI Automation Set up",
        "description": "Map the busywork and wire an AI pipeline around it.",
        "price": 10000,
        "thumb": "/selling/sellers/ai-automation/service-setup.jpg",
        "sold": 45,
        "rating": 4.8,
        "reviewCount": 12
      },
      {
        "id": "custom-ai-chatbot",
        "title": "Custom AI Chatbot",
        "description": "A scoped assistant with tools, evals, and a handoff guide.",
        "price": 35000,
        "thumb": "/selling/sellers/ai-automation/service-chatbot.jpg",
        "sold": 20,
        "rating": 4.9,
        "reviewCount": 8
      }
    ],
    "posts": [
      {
        "kind": "article",
        "id": "local-llm",
        "cover": "/selling/sellers/ai-automation/post-slabs.jpg",
        "title": "Efficient Local LLM on one DGX Spark.",
        "excerpt": "Upload a document, ask in plain language, and get answers that cite their exact page.",
        "readMinutes": 4
      },
      {
        "kind": "photo",
        "id": "spark",
        "src": "/selling/sellers/ai-automation/post-spark.jpg",
        "ratio": "4 / 3"
      },
      {
        "kind": "photo",
        "id": "marketing",
        "src": "/selling/sellers/ai-automation/post-marketing.jpg",
        "ratio": "12 / 13",
        "price": 35000
      },
      {
        "kind": "photo",
        "id": "symposium",
        "src": "/selling/sellers/ai-automation/post-symposium.jpg",
        "ratio": "3 / 4"
      }
    ],
    "reviews": {
      "score": 4.9,
      "total": 20,
      "dimensions": {
        "responseSpeed": 4.9,
        "serviceQuality": 4.9,
        "skill": 5,
        "value": 4.8
      },
      "summary": [
        "Quick response times and clear communication throughout projects",
        "High-quality deliverables results",
        "Flexible to manage"
      ],
      "items": [
        {
          "id": "r1",
          "score": 5,
          "text": "Great results",
          "images": [
            "/selling/sellers/ai-automation/post-marketing.jpg"
          ],
          "author": {
            "name": "Chutima K.",
            "avatar": "/selling/sellers/reviewers/r1.jpg"
          },
          "serviceId": "ai-automation-setup",
          "date": "2026-09-04"
        },
        {
          "id": "r2",
          "score": 4.5,
          "text": "Working with them on AI projects was amazing. Quick response and good qualities.",
          "images": [],
          "author": {
            "name": "Nattapong S.",
            "avatar": "/selling/sellers/reviewers/r2.jpg"
          },
          "serviceId": "custom-ai-chatbot",
          "date": "2026-08-21"
        },
        {
          "id": "r3",
          "score": 5,
          "text": "A powerful AI solution that can solve our problems efficiently.",
          "images": [
            "/selling/sellers/ai-automation/post-spark.jpg"
          ],
          "author": {
            "name": "Sirilak M.",
            "avatar": "/selling/sellers/reviewers/r3.jpg"
          },
          "serviceId": "ai-automation-setup",
          "date": "2026-08-02"
        }
      ]
    },
    "about": {
      "experience": [
        {
          "id": "agicafet",
          "logo": "/selling/sellers/ai-automation/logo-agicafet.jpg",
          "role": "Chief Executive Officer & Chief AI Officer",
          "company": "AGICAFET CO., LTD.",
          "start": "2024-03",
          "end": null
        },
        {
          "id": "tu-lab",
          "logo": "/selling/sellers/ai-automation/logo-thammasat-cs.jpg",
          "role": "Co-Founding Partner, AI HPC Platform Engineering Lab",
          "company": "Department of Computer Science, Thammasat University",
          "start": "2024-01",
          "end": null
        },
        {
          "id": "chula",
          "logo": "/selling/sellers/ai-automation/logo-chula.jpg",
          "role": "Guest Lecturer",
          "company": "Chulalongkorn University",
          "start": "2024-04",
          "end": "2024-12"
        },
        {
          "id": "deeplearning",
          "logo": "/selling/sellers/ai-automation/logo-deeplearning.jpg",
          "role": "Ambassador",
          "company": "DeepLearning.AI",
          "start": "2024-05",
          "end": null
        },
        {
          "id": "ai-alliance",
          "logo": "/selling/sellers/ai-automation/logo-ai-alliance.jpg",
          "role": "Ambassador",
          "company": "The AI Alliance",
          "start": "2023-08",
          "end": null
        },
        {
          "id": "beryll",
          "logo": "/selling/sellers/ai-automation/logo-beryll.jpg",
          "role": "AI Technology Advisor",
          "company": "Beryll",
          "start": "2023-11",
          "end": "2024-01"
        },
        {
          "id": "intefion",
          "logo": "/selling/sellers/ai-automation/logo-intefion.jpg",
          "role": "Senior AI Engineer",
          "company": "Intefion",
          "start": "2023-05",
          "end": "2023-11"
        },
        {
          "id": "axons",
          "logo": "/selling/sellers/ai-automation/logo-axons.jpg",
          "role": "AI Engineer",
          "company": "AXONS",
          "start": "2022-08",
          "end": "2023-05"
        },
        {
          "id": "kmitl",
          "logo": "/selling/sellers/ai-automation/logo-kmitl.jpg",
          "role": "Researcher",
          "company": "Faculty of Information Technology, King Mongkut's Institute of Technology Ladkrabang",
          "start": "2022-05",
          "end": "2024-12"
        },
        {
          "id": "phuetnoi",
          "logo": "/selling/sellers/ai-automation/logo-phuetnoi.jpg",
          "role": "Founder and Engineer",
          "company": "Phuetnoi",
          "start": "2024-04",
          "end": "2024-07"
        },
        {
          "id": "tokyo-tech",
          "logo": "/selling/sellers/ai-automation/logo-tokyo-tech.jpg",
          "role": "Young Scientist and Engineering Advanced Study",
          "company": "Tokyo Institute of Technology",
          "start": "2023-09",
          "end": "2023-10"
        },
        {
          "id": "baksters",
          "logo": "/selling/sellers/ai-automation/logo-baksters.jpg",
          "role": "AI Software Engineer",
          "company": "Baksters",
          "start": "2022-10",
          "end": "2023-01"
        }
      ],
      "education": [
        {
          "id": "kmitl",
          "logo": "/selling/sellers/ai-automation/logo-kmitl.jpg",
          "school": "School of Information Technology, King Mongkut's Institute of Technology Ladkrabang",
          "degree": "Master of Science - MS",
          "field": "Artificial Intelligence",
          "start": "2018-08",
          "end": "2024-05"
        },
        {
          "id": "mahidol",
          "logo": "/selling/sellers/ai-automation/logo-mahidol.jpg",
          "school": "Mahidol University",
          "degree": "Bachelor of Science",
          "field": "Radiologic Technology and Imaging Science",
          "start": "2013-08",
          "end": "2018-05"
        }
      ],
      "skills": [
        "Agentic",
        "Discord",
        "Community Engagement",
        "Artificial Intelligence (AI)"
      ],
      "certificates": [
        {
          "id": "nvidia-isaac",
          "logo": "/selling/sellers/ai-automation/logo-nvidia.jpg",
          "title": "NVIDIA Isaac for Accelerated Robotics",
          "issued": "2025-01",
          "issuer": "NVIDIA"
        },
        {
          "id": "google-ai",
          "logo": "/selling/sellers/ai-automation/logo-google.jpg",
          "title": "Google AI Professional Certificate",
          "issued": "2025-02",
          "issuer": "Google"
        }
      ],
      "languages": [
        {
          "id": "th",
          "name": "Thai",
          "level": "Native or bilingual proficiency"
        },
        {
          "id": "en",
          "name": "English",
          "level": "Professional working proficiency"
        }
      ]
    }
  },
  {
    "id": "web-developer",
    "label": "Web Developer",
    "name": "BigzWeb",
    "handle": "@BigzWeb",
    "followers": 142000,
    "bio": "Website · Application · Full-Stack + AI Development — All-in-One Team",
    "location": "Bangkok, Thailand",
    "avatar": "/selling/sellers/web-developer/avatar.jpg",
    "cover": "/selling/sellers/web-developer/cover.jpg",
    "tags": [
      "Web Development",
      "E-Commerce",
      "Performance"
    ],
    "stats": {
      "earned": 5000000,
      "earnedAtLeast": true,
      "orders": 104,
      "rehires": 45,
      "rating": 4.8
    },
    "services": [
      {
        "id": "one-page",
        "title": "One-Page Website, Sales Page",
        "description": "A fast, mobile-first landing or sales page built to convert, live within days.",
        "price": 15000,
        "thumb": "/selling/sellers/web-developer/service-dd-transport.jpg",
        "sold": 18,
        "rating": 4.8,
        "reviewCount": 14
      },
      {
        "id": "full-site",
        "title": "E-Commerce Websites, Corporate Websites, Real Estate Platforms, and More",
        "description": "Full-stack builds with storefront, back office and integrations, tailored to your business.",
        "price": 35000,
        "thumb": "/selling/sellers/web-developer/post-greengo.jpg",
        "sold": 12,
        "rating": 5,
        "reviewCount": 10
      }
    ],
    "posts": [
      {
        "kind": "photo",
        "id": "haus-clinic",
        "src": "/selling/sellers/web-developer/post-haus-clinic.jpg",
        "ratio": "4 / 5"
      },
      {
        "kind": "photo",
        "id": "greengo",
        "src": "/selling/sellers/web-developer/post-greengo.jpg",
        "ratio": "1 / 1"
      },
      {
        "kind": "article",
        "id": "slow-website",
        "cover": "/selling/sellers/web-developer/post-slow-website.jpg",
        "title": "How Much Does a Slow Website Cost your Business — And How to Check and Fix It Yourself",
        "excerpt": "Think about the last time you clicked a website and saw a blank screen. How many seconds did you wait before leaving?",
        "readMinutes": 7
      },
      {
        "kind": "photo",
        "id": "speed-addict",
        "src": "/selling/sellers/web-developer/post-speed-addict.jpg",
        "ratio": "9 / 16"
      }
    ],
    "reviews": {
      "score": 4.8,
      "total": 30,
      "dimensions": {
        "responseSpeed": 4.8,
        "serviceQuality": 4.8,
        "skill": 4.9,
        "value": 4.7
      },
      "summary": [
        "BigzWeb built a super clean, fast, and fully responsive website that exceeded our requirements.",
        "Communication was smooth, clear, and development milestones were met ahead of schedule.",
        "Exceptional technical execution, code quality, and post-launch support."
      ],
      "items": [
        {
          "id": "r1",
          "score": 5,
          "text": "Great problem-solving skills; transformed complex technical needs into a seamless web platform.",
          "images": [
            "/selling/sellers/web-developer/post-speed-addict.jpg"
          ],
          "author": {
            "name": "Thanawat R.",
            "avatar": "/selling/sellers/reviewers/r8.jpg"
          },
          "serviceId": "full-site",
          "date": "2026-09-04"
        },
        {
          "id": "r2",
          "score": 4.5,
          "text": "Outstanding optimization for SEO, mobile responsiveness, and page loading speed.",
          "images": [
            "/selling/sellers/web-developer/post-haus-clinic.jpg"
          ],
          "author": {
            "name": "Patcharapa W.",
            "avatar": "/selling/sellers/reviewers/r9.jpg"
          },
          "serviceId": "one-page",
          "date": "2026-08-21"
        }
      ]
    },
    "about": {
      "experience": [
        {
          "id": "bigzweb",
          "logo": "/selling/sellers/web-developer/logo-bigzweb.png",
          "role": "Founder",
          "company": "BIGZWEB",
          "start": "2010-01",
          "end": null
        }
      ],
      "education": [
        {
          "id": "buu",
          "school": "Burapha University",
          "degree": "Engineering"
        }
      ],
      "skills": [
        "Web Development (HTML/CSS/JS/React)",
        "Full-Stack & API Integration",
        "E-Commerce & CMS Platforms",
        "Performance & SEO Optimization"
      ]
    }
  }
];
