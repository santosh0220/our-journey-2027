// OUR STORY: change the words here, nothing else needs to change.
// To show a photo in a chapter, put it in the "photos" folder and set
//   photo: "photos/first-day.jpg"
const STORY = {
  title: "For my Gugu",
  intro: "Our story, from Santosh",
  chapters: [
    {
      when: "31 May 2024",
      title: "It began on your birthday",
      text: "I found you on Instagram on your birthday. One chat became many, Instagram became WhatsApp, and soon no day felt complete without you.",
      photo: ""
    },
    {
      when: "Hyderabad and Odisha",
      title: "So near, so far",
      text: "I was in Hyderabad. You were in Odisha. Two states between us, and still you were the closest person I had.",
      photo: ""
    },
    {
      when: "August 2025",
      title: "The first time we met",
      text: "I took a bus all the way to Odisha, and you came to meet me. Then we sat in a bus together, to Baripada. After that I went back to Hyderabad and you went home, but nothing was the same.",
      photo: ""
    },
    {
      when: "The second time",
      title: "A train, then a bus with you",
      text: "This time I came by train. From there we took the bus together, back to our same place, Baripada. And then, one more goodbye.",
      photo: ""
    },
    {
      when: "The third time",
      title: "Baripada, again",
      text: "I came by train, you came by bus, and Baripada brought us together once more. Every goodbye got harder, because every meeting made me more sure.",
      photo: ""
    },
    {
      when: "1 January 2027",
      title: "Happy New Year, Gugu",
      text: "This is the year we have been waiting for. The year we stop saying goodbye.",
      photo: "",
      countdown: true,
      button: "Light the fireworks", action: "fireworks"
    },
    {
      when: "At the end of 2027",
      title: "Abhilipsa weds Santosh",
      text: "This year my girlfriend becomes my wife. With the holy fire, the flowers and our families around us, I will hold your hand and never let it go.",
      photo: "",
      button: "Shower the flowers", action: "flowers"
    },
    {
      when: "And after that",
      title: "Our home in Hyderabad",
      text: "No more buses to catch, no more trains to leave on. Just you and me, going home to the same door. I love you, Gugu.",
      photo: ""
    }
  ],
  // The photo wall at the very end. "focus" is the part of the photo to keep in view, from left to right.
  album: {
    title: "The real us",
    photos: [
      { src: "photos/web/her.jpg", caption: "You", focus: "76%", half: true },
      { src: "photos/web/him.jpg", caption: "Me", focus: "50%", half: true },
      { src: "photos/web/us.jpg", caption: "Us" },
      { src: "photos/web/us-two.jpg", caption: "Always us" }
    ],
    closing: "Forever yours, Santosh"
  }
};
