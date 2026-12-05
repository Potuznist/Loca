/** Картка добірки за настроєм */
export interface MoodConfig {
  name: string;
  subtitle: string;
  coverImage: string;
  gradientFrom: string;
  gradientTo: string;
}

// Добірки за настроєм: лише оформлення карток. Самих добірок на бекенді ще немає — сторінка показує «скоро».
export const moods: Record<string, MoodConfig> = {
  'calm-evening': {
    name: "Спокійний вечір",
    subtitle: "М'яка музика для відпочинку і умиротворення",
    coverImage: "https://images.unsplash.com/photo-1731275956984-44abf12b281f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjYWxtJTIwZXZlbmluZyUyMHN1bnNldCUyMGFtYmllbnR8ZW58MXx8fHwxNzc0OTY1OTI0fDA&ixlib=rb-4.1.0&q=80&w=1080",
    gradientFrom: "#312e81",
    gradientTo: "#1d4ed8",
  },
  'study': {
    name: "Для навчання",
    subtitle: "Музика без відволікань — для продуктивної роботи",
    coverImage: "https://images.unsplash.com/photo-1617239098289-ad0ee436361e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxzdHVkeSUyMGJvb2tzJTIwY29mZmVlfGVufDF8fHx8MTc3NDk2NTkyNHww&ixlib=rb-4.1.0&q=80&w=1080",
    gradientFrom: "#065f46",
    gradientTo: "#0f766e",
  },
  'road': {
    name: "Дорога",
    subtitle: "Треки для подорожей і довгих поїздок",
    coverImage: "https://images.unsplash.com/photo-1589577507866-d0a067bf8920?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxyb2FkJTIwdHJpcCUyMGNhciUyMGRyaXZpbmd8ZW58MXx8fHwxNzc0OTY1OTI0fDA&ixlib=rb-4.1.0&q=80&w=1080",
    gradientFrom: "#9a3412",
    gradientTo: "#b91c1c",
  },
  'workout': {
    name: "Тренування",
    subtitle: "Потужні треки для заряду енергії та мотивації",
    coverImage: "https://images.unsplash.com/photo-1584827386916-b5351d3ba34b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxneW0lMjB3b3Jrb3V0JTIwZml0bmVzc3xlbnwxfHx8fDE3NzQ4OTIwNjh8MA&ixlib=rb-4.1.0&q=80&w=1080",
    gradientFrom: "#9f1239",
    gradientTo: "#be185d",
  },
  'party': {
    name: "Вечірка",
    subtitle: "Гучні хіти для незабутніх вечорів і танцпольоту",
    coverImage: "https://images.unsplash.com/photo-1766933161362-ccf4050529a0?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwYXJ0eSUyMGNlbGVicmF0aW9uJTIwbGlnaHRzfGVufDF8fHx8MTc3NDg4MjkxM3ww&ixlib=rb-4.1.0&q=80&w=1080",
    gradientFrom: "#86198f",
    gradientTo: "#6d28d9",
  },
  'melancholy': {
    name: "Меланхолія",
    subtitle: "Задумливі мелодії для тихих та рефлексивних моментів",
    coverImage: "https://images.unsplash.com/photo-1753041261065-01d9c9a6bf04?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxyYWluJTIwbWVsYW5jaG9saWMlMjB3aW5kb3d8ZW58MXx8fHwxNzc0OTY1OTI1fDA&ixlib=rb-4.1.0&q=80&w=1080",
    gradientFrom: "#1e293b",
    gradientTo: "#374151",
  },
};
