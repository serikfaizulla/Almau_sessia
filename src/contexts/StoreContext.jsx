import { createContext, useContext, useEffect, useMemo, useState } from 'react';

// ---------------------------------------------------------------
// Контексты — это "общие хранилища" данных, к которым можно
// обращаться из любого компонента без передачи props вручную.
// У нас их два: один для корзины, другой для избранного.
// ---------------------------------------------------------------
const CartContext = createContext(null);
const WishlistContext = createContext(null);

// Ключи, под которыми данные лежат в localStorage браузера
const CART_STORAGE_KEY = 'nexora-cart-v1';
const WISHLIST_STORAGE_KEY = 'nexora-wishlist-v1';

// Максимальное количество одного товара в корзине
const MAX_QUANTITY = 99;

// ---------------------------------------------------------------
// Читает данные из localStorage.
// key      — под каким ключом искать данные
// isValid  — функция, которая проверяет, что данные имеют правильный вид
// Если данных нет, они повреждены или localStorage недоступен,
// возвращаем пустой массив.
// ---------------------------------------------------------------
function readStoredValue(key, isValid) {
  try {
    const storedValue = window.localStorage.getItem(key);

    // Ничего не сохранено — начинаем с пустого массива
    if (!storedValue) {
      return [];
    }

    // Из текста превращаем обратно в массив
    const parsedValue = JSON.parse(storedValue);

    // Если данные выглядят правильно — используем их
    if (isValid(parsedValue) === true) {
      return parsedValue;
    }

    // Данные неправильные — удаляем их, чтобы не мешали
    window.localStorage.removeItem(key);
    return [];
  } catch (error) {
    // Сюда попадаем, если JSON сломан или localStorage недоступен
    try {
      window.localStorage.removeItem(key);
    } catch (innerError) {
      // Браузер мог запретить localStorage.
      // Ничего страшного: магазин будет работать только в памяти.
    }
    return [];
  }
}

// ---------------------------------------------------------------
// Проверяет, что корзина имеет правильный формат:
// это массив объектов вида { id: 'строка', quantity: число от 1 до 99 },
// причём id не повторяются и других полей в объектах нет.
// ---------------------------------------------------------------
function isValidCart(value) {
  // Корзина должна быть массивом
  if (!Array.isArray(value)) {
    return false;
  }

  // Сюда будем записывать уже встреченные id, чтобы найти повторы
  const seenIds = [];

  for (let i = 0; i < value.length; i++) {
    const item = value[i];

    // Элемент должен быть объектом (не null и не число и т.п.)
    if (item === null || item === undefined) {
      return false;
    }
    if (typeof item !== 'object') {
      return false;
    }

    // id должен быть строкой
    if (typeof item.id !== 'string') {
      return false;
    }

    // quantity должно быть целым числом от 1 до MAX_QUANTITY
    if (!Number.isInteger(item.quantity)) {
      return false;
    }
    if (item.quantity < 1) {
      return false;
    }
    if (item.quantity > MAX_QUANTITY) {
      return false;
    }

    // В объекте не должно быть лишних полей, только id и quantity
    const keys = Object.keys(item);
    for (let j = 0; j < keys.length; j++) {
      const keyName = keys[j];
      if (keyName !== 'id' && keyName !== 'quantity') {
        return false;
      }
    }

    // id не должен повторяться
    if (seenIds.includes(item.id)) {
      return false;
    }
    seenIds.push(item.id);
  }

  // Все проверки пройдены
  return true;
}

// ---------------------------------------------------------------
// Проверяет, что избранное — это массив строк (id товаров) без повторов.
// ---------------------------------------------------------------
function isValidWishlist(value) {
  if (!Array.isArray(value)) {
    return false;
  }

  const seenIds = [];

  for (let i = 0; i < value.length; i++) {
    const id = value[i];

    // Каждый id должен быть строкой
    if (typeof id !== 'string') {
      return false;
    }

    // И не должен повторяться
    if (seenIds.includes(id)) {
      return false;
    }
    seenIds.push(id);
  }

  return true;
}

// ---------------------------------------------------------------
// StoreProvider — компонент-обёртка. Всё приложение оборачивается в него,
// и тогда внутри доступны корзина и избранное.
// ---------------------------------------------------------------
export function StoreProvider({ children }) {
  // Состояние корзины. Начальное значение берём из localStorage.
  // Передаём функцию, чтобы чтение выполнилось только один раз при старте.
  const [cartItems, setCartItems] = useState(function () {
    return readStoredValue(CART_STORAGE_KEY, isValidCart);
  });

  // Состояние избранного (массив id товаров)
  const [wishlistIds, setWishlistIds] = useState(function () {
    return readStoredValue(WISHLIST_STORAGE_KEY, isValidWishlist);
  });

  // Каждый раз, когда корзина изменилась, сохраняем её в localStorage
  useEffect(
    function () {
      try {
        window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
      } catch (error) {
        // Если сохранить нельзя, корзина всё равно работает в этом сеансе
      }
    },
    [cartItems]
  );

  // То же самое для избранного
  useEffect(
    function () {
      try {
        window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
      } catch (error) {
        // Если сохранить нельзя, избранное всё равно работает в этом сеансе
      }
    },
    [wishlistIds]
  );

  // -------------------------------------------------------------
  // Добавить товар в корзину.
  // Если товар уже есть — увеличиваем количество на 1 (но не больше 99).
  // Если нет — добавляем с количеством 1.
  // -------------------------------------------------------------
  function addToCart(productId) {
    setCartItems(function (currentItems) {
      // Ищем, есть ли уже такой товар в корзине
      let found = false;
      for (let i = 0; i < currentItems.length; i++) {
        if (currentItems[i].id === productId) {
          found = true;
        }
      }

      // Новый массив, который мы вернём (состояние нельзя менять напрямую)
      const newItems = [];

      if (found === true) {
        // Товар уже в корзине: копируем все товары, у нужного увеличиваем количество
        for (let i = 0; i < currentItems.length; i++) {
          const item = currentItems[i];

          if (item.id === productId) {
            let newQuantity = item.quantity + 1;
            if (newQuantity > MAX_QUANTITY) {
              newQuantity = MAX_QUANTITY;
            }
            newItems.push({ id: item.id, quantity: newQuantity });
          } else {
            newItems.push(item);
          }
        }
      } else {
        // Товара ещё нет: копируем старые и добавляем новый в конец
        for (let i = 0; i < currentItems.length; i++) {
          newItems.push(currentItems[i]);
        }
        newItems.push({ id: productId, quantity: 1 });
      }

      return newItems;
    });
  }

  // -------------------------------------------------------------
  // Установить количество товара в корзине.
  // Защищаемся от плохих значений: не число, дробное, меньше 1, больше 99.
  // -------------------------------------------------------------
  function updateCartQuantity(productId, quantity) {
    // Превращаем в число. Если получилось 0 или NaN — берём 1.
    let safeQuantity = Number(quantity);
    if (!safeQuantity) {
      safeQuantity = 1;
    }

    // Округляем вниз до целого (2.7 станет 2)
    safeQuantity = Math.floor(safeQuantity);

    // Ограничиваем диапазоном от 1 до MAX_QUANTITY
    if (safeQuantity < 1) {
      safeQuantity = 1;
    }
    if (safeQuantity > MAX_QUANTITY) {
      safeQuantity = MAX_QUANTITY;
    }

    setCartItems(function (currentItems) {
      const newItems = [];

      for (let i = 0; i < currentItems.length; i++) {
        const item = currentItems[i];

        if (item.id === productId) {
          // У нужного товара ставим новое количество
          newItems.push({ id: item.id, quantity: safeQuantity });
        } else {
          // Остальные оставляем как есть
          newItems.push(item);
        }
      }

      return newItems;
    });
  }

  // -------------------------------------------------------------
  // Убрать товар из корзины полностью
  // -------------------------------------------------------------
  function removeFromCart(productId) {
    setCartItems(function (currentItems) {
      const newItems = [];

      for (let i = 0; i < currentItems.length; i++) {
        const item = currentItems[i];

        // Копируем только те товары, id которых не совпадает с удаляемым
        if (item.id !== productId) {
          newItems.push(item);
        }
      }

      return newItems;
    });
  }

  // -------------------------------------------------------------
  // Очистить корзину (например, после оформления заказа)
  // -------------------------------------------------------------
  function clearCart() {
    setCartItems([]);
  }

  // -------------------------------------------------------------
  // Добавить товар в избранное, а если он уже там — убрать
  // -------------------------------------------------------------
  function toggleWishlist(productId) {
    setWishlistIds(function (currentIds) {
      const newIds = [];

      if (currentIds.includes(productId)) {
        // Товар уже в избранном: копируем все, кроме него
        for (let i = 0; i < currentIds.length; i++) {
          if (currentIds[i] !== productId) {
            newIds.push(currentIds[i]);
          }
        }
      } else {
        // Товара нет: копируем все и добавляем его в конец
        for (let i = 0; i < currentIds.length; i++) {
          newIds.push(currentIds[i]);
        }
        newIds.push(productId);
      }

      return newIds;
    });
  }

  // -------------------------------------------------------------
  // Общее количество товаров в корзине (сумма всех quantity).
  // useMemo пересчитывает значение только когда cartItems изменился.
  // -------------------------------------------------------------
  const cartCount = useMemo(
    function () {
      let total = 0;

      for (let i = 0; i < cartItems.length; i++) {
        total = total + cartItems[i].quantity;
      }

      return total;
    },
    [cartItems]
  );

  // Всё, что отдаём наружу через CartContext
  const cartValue = useMemo(
    function () {
      return {
        cartItems: cartItems,
        cartCount: cartCount,
        addToCart: addToCart,
        updateCartQuantity: updateCartQuantity,
        removeFromCart: removeFromCart,
        clearCart: clearCart,
      };
    },
    [cartItems, cartCount]
  );

  // Всё, что отдаём наружу через WishlistContext
  const wishlistValue = useMemo(
    function () {
      return {
        wishlistIds: wishlistIds,
        toggleWishlist: toggleWishlist,
      };
    },
    [wishlistIds]
  );

  // Оборачиваем детей в оба провайдера, чтобы они получили доступ к данным
  return (
    <CartContext.Provider value={cartValue}>
      <WishlistContext.Provider value={wishlistValue}>
        {children}
      </WishlistContext.Provider>
    </CartContext.Provider>
  );
}

// ---------------------------------------------------------------
// Хук для получения корзины в любом компоненте:
// const { cartItems, addToCart } = useCart();
// ---------------------------------------------------------------
export function useCart() {
  const value = useContext(CartContext);

  // Если value пустой, значит компонент вне StoreProvider — это ошибка
  if (!value) {
    throw new Error('useCart must be used inside StoreProvider.');
  }

  return value;
}

// ---------------------------------------------------------------
// Хук для получения избранного в любом компоненте:
// const { wishlistIds, toggleWishlist } = useWishlist();
// ---------------------------------------------------------------
export function useWishlist() {
  const value = useContext(WishlistContext);

  if (!value) {
    throw new Error('useWishlist must be used inside StoreProvider.');
  }

  return value;
}