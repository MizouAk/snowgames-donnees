import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../Component/Buttons';
import { getCategoriesCached } from '../config/api';
import './CategoriesButtons.css'

function CategoriesButtons() {
  const [categories, setCategories] = useState([]);
  const [, setSearchParams] = useSearchParams();
  const [searchParams] = useSearchParams();
  const currentSearch = searchParams.get('search') || '';

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const list = await getCategoriesCached();
        setCategories(list);
      } catch (err) {
        console.error('Error fetching categories:', err);
      }
    };

    fetchCategories();
  }, []);

  const handleCategoryClick = (categoryId) => {
    // When clicking a category, CLEAR search and apply only category filter
    const params = new URLSearchParams();
    if (categoryId) {
      params.append('category_id', categoryId);
    }
    setSearchParams(params);
  };

  const handleShowAll = () => {
    setSearchParams({});
  };

  return (
    <div className="categories-buttons">
      <Button name="Tous" onClick={handleShowAll} />
      {categories.map((category) => (
        <Button
          key={category.id}
          name={category.name}
          onClick={() => handleCategoryClick(category.id)}
        />
      ))}
    </div>
  );
}

export default CategoriesButtons;
