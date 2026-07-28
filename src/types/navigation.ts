export type Category = {
  id: string;
  name: string;
  description: string;
};

export type Site = {
  id: string;
  title: string;
  url: string;
  description: string;
  categoryId: string;
  tags: string[];
  featured: boolean;
};
