/** The pictures someone can choose for their post office. The drawings are in web/src/components/Avatar.tsx. */
export const AVATARS = [
  "postie", "owl", "penguin", "chick", "duck", "fox", "cat", "dog", "bear", "panda", "koala", "rabbit",
  "mouse", "lion", "tiger", "pig", "frog", "raccoon", "monkey", "elephant", "sheep", "robot", "snowman", "gingerbread",
] as const;
export type AvatarName = (typeof AVATARS)[number];
